import { test } from "node:test";
import assert from "node:assert/strict";
import { callTool, createClient, resolveGeography, ToolError } from "../src/index.js";

/* Mock Census API: tabular [header, ...rows] responses keyed by geography. */

const BASE_VALUES = {
  B01003_001E: 300000, // total population
  B19013_001E: 60000, // median household income
  B19301_001E: 40000, // per capita income
  B17001_001E: 290000, // poverty universe
  B17001_002E: 58000, // below poverty -> 20%
  B01002_001E: 35.5, // median age
  B01001_002E: 147000, // male
  B01001_026E: 153000, // female
  B02001_001E: 300000,
  B02001_002E: 180000, // white alone 60%
  B02001_003E: 75000, // black alone 25%
  B02001_004E: 1500,
  B02001_005E: 15000,
  B02001_006E: 300,
  B02001_007E: 7200,
  B02001_008E: 21000,
  B03003_001E: 300000,
  B03003_003E: 12000, // Hispanic/Latino 4%
  B25001_001E: 160000, // housing units
  B25003_001E: 140000, // occupied
  B25003_002E: 70000, // owner
  B25003_003E: 70000, // renter
  B25064_001E: -666666666, // median rent: ACS missing-data sentinel
  B25077_001E: 200000, // median home value
  B25010_001E: 2.1, // average household size
};

const NAMES = {
  "place:61000|state:42": "Pittsburgh city, Pennsylvania",
  "state:42|": "Pennsylvania",
  "state:36|": "New York",
  "county:003|state:42": "Allegheny County, Pennsylvania",
  "county:007|state:42": "Beaver County, Pennsylvania",
  "tract:020100|state:42 county:003": "Census Tract 201, Allegheny County, Pennsylvania",
  "zip code tabulation area:15213|": "ZCTA5 15213",
};

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

/**
 * @param {{scaleByFor?: Record<string, number>, requests?: string[]}} opts
 * scaleByFor multiplies every value for a given `for` clause (compare tests).
 */
function mockCensusFetch({ scaleByFor = {}, requests = [] } = {}) {
  return async (url) => {
    requests.push(String(url));
    const parsed = new URL(url);
    if (parsed.pathname.endsWith("/variables.json")) {
      return jsonResponse({
        variables: {
          NAME: { label: "Geographic Area Name" },
          B25064_001E: {
            label: "Estimate!!Median gross rent",
            concept: "Median Gross Rent (Dollars)",
            group: "B25064",
            attributes: "B25064_001M",
          },
          B99999_001E: {
            label: "Estimate!!Median rent burden widget",
            concept: "Widgets",
            group: "B99999",
          },
          B01003_001E: {
            label: "Estimate!!Total",
            concept: "Total Population",
            group: "B01003",
          },
        },
      });
    }
    const get = parsed.searchParams.get("get").split(",");
    const forGeo = parsed.searchParams.get("for");
    const inGeo = parsed.searchParams.get("in") ?? "";

    // Geography list endpoints used by name resolution / lookup.
    if (forGeo === "county:*") {
      const rows = [
        ["Allegheny County, Pennsylvania", "42", "003"],
        ["Beaver County, Pennsylvania", "42", "007"],
        ["Butler County, Pennsylvania", "42", "019"],
      ];
      return jsonResponse([["NAME", "state", "county"], ...rows]);
    }
    if (forGeo === "place:*") {
      const rows = [
        ["Pittsburgh city, Pennsylvania", "42", "61000"],
        ["Beaver Falls city, Pennsylvania", "42", "05296"],
      ];
      return jsonResponse([["NAME", "state", "place"], ...rows]);
    }

    const scale = scaleByFor[forGeo] ?? 1;
    const name = NAMES[`${forGeo}|${inGeo}`] ?? "Somewhere, USA";
    const row = get.map((variable) => {
      if (variable === "NAME") return name;
      const estimate = variable.replace(/M$/, "E");
      const base = BASE_VALUES[estimate];
      if (base === undefined) return null;
      if (variable.endsWith("M")) return String(Math.round(Math.abs(base) * 0.02));
      return String(base * scale);
    });
    // Census echoes geography columns after the requested variables.
    const geoColumns = forGeo.split(":")[0] === "zip code tabulation area"
      ? ["zip code tabulation area"]
      : [forGeo.split(":")[0]];
    const geoValues = [forGeo.split(":")[1]];
    if (inGeo) {
      for (const part of inGeo.split(" ")) {
        geoColumns.push(part.split(":")[0]);
        geoValues.push(part.split(":")[1]);
      }
    }
    return jsonResponse([[...get, ...geoColumns], [...row, ...geoValues]]);
  };
}

const deps = (opts) => ({ fetchImpl: mockCensusFetch(opts), env: {} });

test("acs_profile: place by name, chunked requests, MOE, derived rates, sentinel -> null", async () => {
  const requests = [];
  const profile = await callTool(
    "acs_profile",
    { geography: "Pittsburgh, PA" },
    deps({ requests }),
  );
  assert.equal(profile.geography.name, "Pittsburgh city, Pennsylvania");
  assert.equal(profile.geography.geoid, "4261000");
  assert.equal(profile.year, 2023);
  assert.equal(profile.dataset, "acs/acs5");
  assert.equal(profile.authenticated, false);
  assert.match(profile.headline, /population 300,000/);

  // 25 preset metrics x (estimate + MOE) + NAME = 51 variables -> 2 chunks
  // under the Census API's 50-variable limit.
  assert.equal(requests.length, 2);
  for (const url of requests) {
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("for"), "place:61000");
    assert.equal(parsed.searchParams.get("in"), "state:42");
    assert.ok(parsed.searchParams.get("get").split(",").length <= 50);
    assert.equal(parsed.searchParams.has("key"), false);
  }

  assert.equal(profile.metrics.total_population.value, 300000);
  assert.equal(profile.metrics.median_household_income.value, 60000);
  assert.ok(profile.metrics.total_population.margin_of_error > 0);
  assert.equal(profile.metrics.median_gross_rent.value, null, "ACS sentinel becomes null");

  assert.equal(profile.derived.poverty_rate_pct.value, 20);
  assert.equal(profile.derived.white_alone_pct.value, 60);
  assert.equal(profile.derived.black_alone_pct.value, 25);
  assert.equal(profile.derived.hispanic_or_latino_pct.value, 4);
  assert.equal(profile.derived.owner_occupied_pct.value, 50);
  assert.equal(profile.derived.vacancy_rate_pct.value, 12.5);
  assert.equal(profile.derived.female_share_pct.value, 51);
});

test("acs_profile: state string + category subset = one request, no MOE when disabled", async () => {
  const requests = [];
  const profile = await callTool(
    "acs_profile",
    { geography: "PA", categories: ["income"], include_moe: false },
    deps({ requests }),
  );
  assert.equal(requests.length, 1);
  assert.deepEqual(Object.keys(profile.metrics), [
    "median_household_income",
    "per_capita_income",
  ]);
  assert.equal(profile.metrics.median_household_income.margin_of_error, undefined);
});

test("acs_profile: county object, tract GEOID, and bare ZCTA geographies", async () => {
  const county = await callTool(
    "acs_profile",
    { geography: { type: "county", state: "Pennsylvania", county: "003" }, categories: ["population"] },
    deps(),
  );
  assert.equal(county.geography.geoid, "42003");
  assert.equal(county.geography.name, "Allegheny County, Pennsylvania");

  const tract = await callTool(
    "acs_profile",
    { geography: "tract:42003020100", categories: ["population"] },
    deps(),
  );
  assert.equal(tract.geography.type, "tract");
  assert.equal(tract.geography.in_geography, "state:42 county:003");

  const zcta = await callTool(
    "acs_profile",
    { geography: "15213", categories: ["population"] },
    deps(),
  );
  assert.equal(zcta.geography.type, "zcta");
  assert.equal(zcta.geography.for_geography, "zip code tabulation area:15213");
  assert.ok(zcta.notes.some((n) => n.includes("ZCTA")));
});

test("acs_profile: county name not in bundle resolves through the Census API", async () => {
  const requests = [];
  const profile = await callTool(
    "acs_profile",
    { geography: "Beaver County, PA", categories: ["population"] },
    deps({ requests }),
  );
  assert.equal(profile.geography.geoid, "42007");
  assert.ok(requests.some((u) => new URL(u).searchParams.get("for") === "county:*"));
});

test("acs_profile: validation errors are clear ToolErrors", async () => {
  await assert.rejects(
    callTool("acs_profile", { geography: "15213", dataset: "acs1" }, deps()),
    /not published for ZCTAs/,
  );
  await assert.rejects(
    callTool("acs_profile", { geography: "Washington County" }, deps()),
    /matches counties in several states/,
  );
  await assert.rejects(
    callTool("acs_profile", { geography: "PA", categories: ["vibes"] }, deps()),
    /"categories" must be/,
  );
  await assert.rejects(
    callTool("acs_profile", { geography: "PA", year: 1800 }, deps()),
    /"year" must be an integer/,
  );
  await assert.rejects(callTool("acs_profile", {}, deps()), /"geography" is required/);
});

test("acs_compare: side-by-side rows with difference and percent difference", async () => {
  const result = await callTool(
    "acs_compare",
    { geography_a: "PA", geography_b: "NY", label_b: "New York State" },
    deps({ scaleByFor: { "state:36": 1.5 } }),
  );
  assert.equal(result.a.label, "Pennsylvania");
  assert.equal(result.b.label, "New York State");
  const income = result.comparison.find((r) => r.metric === "median_household_income");
  assert.equal(income.a, 60000);
  assert.equal(income.b, 90000);
  assert.equal(income.difference_b_minus_a, 30000);
  assert.equal(income.percent_difference, 50);
  assert.equal(income.higher, "b");
  // Derived percent rows: same rate both sides -> 0 percentage points.
  const poverty = result.comparison.find((r) => r.metric === "poverty_rate_pct");
  assert.equal(poverty.a, 20);
  assert.equal(poverty.difference_b_minus_a, 0);
  assert.equal(poverty.higher, "equal");
  // Missing on both sides -> nulls, not NaN.
  const rent = result.comparison.find((r) => r.metric === "median_gross_rent");
  assert.equal(rent.percent_difference, null);
  assert.equal(rent.higher, null);
});

test("acs_variables_search: bundled catalog ranks preset variables", async () => {
  const result = await callTool(
    "acs_variables_search",
    { query: "median gross rent" },
    deps(),
  );
  assert.equal(result.results[0].code, "B25064_001E");
  assert.equal(result.results[0].preset_key, "median_gross_rent");
  assert.ok(result.catalog_size > 50);
  assert.match(result.note, /live:true/);

  const byCode = await callTool("acs_variables_search", { query: "B15003" }, deps());
  assert.ok(byCode.results.length >= 5);
  assert.ok(byCode.results.every((r) => r.code.startsWith("B15003")));
});

test("acs_variables_search: live catalog search", async () => {
  const requests = [];
  const result = await callTool(
    "acs_variables_search",
    { query: "median rent", live: true, year: 2022 },
    deps({ requests }),
  );
  assert.match(requests[0], /\/data\/2022\/acs\/acs5\/variables\.json/);
  assert.equal(result.catalog_size, 3);
  assert.deepEqual(
    result.results.map((r) => r.code).sort(),
    ["B25064_001E", "B99999_001E"],
  );
});

test("geography_lookup: bundled state/county/place and GEOID reverse lookup", async () => {
  const state = await callTool("geography_lookup", { query: "Pennsylvania" }, deps());
  assert.equal(state.results[0].fips, "42");

  const county = await callTool(
    "geography_lookup",
    { query: "Allegheny", type: "county" },
    deps(),
  );
  assert.equal(county.results[0].geoid, "42003");
  assert.equal(county.results[0].source, "bundled");

  const byGeoid = await callTool("geography_lookup", { query: "4261000" }, deps());
  assert.equal(byGeoid.results[0].name, "Pittsburgh");

  assert.ok(county.bundled_coverage.counties >= 100);
  assert.equal(county.bundled_coverage.states, 52);
});

test("geography_lookup: API fallback within a state, hint when no match", async () => {
  const found = await callTool(
    "geography_lookup",
    { query: "Beaver", type: "county", state: "PA" },
    deps(),
  );
  assert.equal(found.results[0].geoid, "42007");
  assert.equal(found.results[0].source, "census-api");

  const missing = await callTool(
    "geography_lookup",
    { query: "Nonexistentville" },
    deps(),
  );
  assert.equal(missing.total, 0);
  assert.match(missing.hint, /Add a state/);

  await assert.rejects(
    callTool("geography_lookup", { query: "Beaver", source: "api" }, deps()),
    /needs a "state"/,
  );
});

test("CENSUS_API_KEY is sent when set and redacted from errors", async () => {
  const requests = [];
  const profile = await callTool(
    "acs_profile",
    { geography: "PA", categories: ["population"] },
    { fetchImpl: mockCensusFetch({ requests }), env: { CENSUS_API_KEY: "secret-key-123" } },
  );
  assert.equal(profile.authenticated, true);
  assert.equal(new URL(requests[0]).searchParams.get("key"), "secret-key-123");

  const failing = async () => jsonResponse("boom", { ok: false, status: 500 });
  await assert.rejects(
    callTool(
      "acs_profile",
      { geography: "PA", categories: ["population"] },
      { fetchImpl: failing, env: { CENSUS_API_KEY: "secret-key-123" } },
    ),
    (error) => {
      assert.ok(error instanceof ToolError);
      assert.match(error.message, /HTTP 500/);
      assert.ok(!error.message.includes("secret-key-123"), "key must not leak");
      assert.match(error.message, /REDACTED/);
      return true;
    },
  );
});

test("library API: createClient + resolveGeography", async () => {
  const census = createClient(deps());
  const profile = await census.acsProfile({
    geography: { type: "county", county: "42003" },
    categories: ["population", "income"],
  });
  assert.equal(profile.geography.geoid, "42003");

  const geo = await census.resolveGeography("place:4261000");
  assert.equal(geo.for_geography, "place:61000");
  assert.equal(geo.in_geography, "state:42");

  const direct = await resolveGeography({ type: "state", state: "42" }, {}, deps());
  assert.equal(direct.name, "Pennsylvania");

  await assert.rejects(census.callTool("nope", {}), /Unknown tool "nope"/);
});
