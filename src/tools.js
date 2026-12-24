/**
 * Tool definitions and handlers for census-explorer.
 *
 * Every handler is read-only, takes plain JSON arguments, and returns a
 * plain JSON-serializable object. Network access goes through an injectable
 * `fetchImpl` and credentials through an injectable `env` object so tests
 * can run fully offline with mocked responses. `CENSUS_API_KEY` is optional:
 * the Census API works keyless at lower rate limits.
 */

import {
  STATES,
  COUNTIES,
  PLACES,
  findState,
  findBundledCounties,
  findBundledPlaces,
  searchBundled,
  stripGeographySuffix,
} from "./geography.js";
import {
  CATEGORIES,
  PRESET_VARIABLES,
  BUNDLED_CATALOG,
  presetMetrics,
  searchCatalog,
} from "./variables.js";

export class ToolError extends Error {
  constructor(message) {
    super(message);
    this.name = "ToolError";
  }
}

const USER_AGENT = "census-explorer/0.1.0 (+https://github.com/)";
const DEFAULT_TIMEOUT_MS = 20_000;
export const DEFAULT_YEAR = 2023;
const MAX_VARIABLES_PER_REQUEST = 50; // Census API hard limit per `get=`

/* ------------------------------------------------------------------ */
/* Tool schemas (advertised via tools/list)                            */
/* ------------------------------------------------------------------ */

const geographySchema = {
  description:
    "Geography as a string or object. Strings: \"PA\" / \"Pennsylvania\" / " +
    "\"state:42\" (state), \"Allegheny County, PA\" / \"county:42003\" (county), " +
    "\"Pittsburgh, PA\" / \"place:4261000\" (place), \"tract:42003020100\" (tract), " +
    "\"15213\" / \"zcta:15213\" (ZIP Code Tabulation Area), \"us\". Objects: " +
    "{type:\"state\",state:\"PA\"}, {type:\"county\",state:\"PA\",county:\"003\"} " +
    "(county may also be a name or 5-digit GEOID), {type:\"place\",state:\"PA\"," +
    "place:\"61000\"} (or a name / 7-digit GEOID), {type:\"tract\",state:\"PA\"," +
    "county:\"003\",tract:\"020100\"} (or an 11-digit GEOID in tract), " +
    "{type:\"zcta\",zcta:\"15213\"}.",
  oneOf: [
    { type: "string" },
    {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["us", "state", "county", "place", "tract", "zcta"],
        },
        state: { type: "string", description: "State FIPS, abbreviation, or name." },
        county: { type: "string", description: "County FIPS (3-digit), GEOID (5-digit), or name." },
        place: { type: "string", description: "Place FIPS (5-digit), GEOID (7-digit), or name." },
        tract: { type: "string", description: "Tract code (6-digit) or GEOID (11-digit)." },
        zcta: { type: "string", description: "5-digit ZIP Code Tabulation Area." },
        name: { type: "string", description: "County/place name (with state), as an alternative to codes." },
        geoid: { type: "string", description: "Full GEOID; type is inferred from its length when omitted." },
      },
      additionalProperties: false,
    },
  ],
};

const yearSchema = {
  type: "integer",
  minimum: 2005,
  maximum: 2100,
  default: DEFAULT_YEAR,
  description: `ACS release year (default ${DEFAULT_YEAR}).`,
};

const datasetSchema = {
  type: "string",
  enum: ["acs5", "acs1"],
  default: "acs5",
  description:
    "acs5 = 5-year estimates (all geographies incl. tract/ZCTA); " +
    "acs1 = 1-year estimates (only places/counties of 65,000+ people; no tracts or ZCTAs).",
};

const categoriesSchema = {
  type: "array",
  items: { type: "string", enum: CATEGORIES },
  description: `Preset categories to include (default: all of ${CATEGORIES.join(", ")}).`,
};

export const TOOL_DEFINITIONS = [
  {
    name: "acs_profile",
    description:
      "One-call American Community Survey (ACS) profile for a state, county, " +
      "place, census tract, or ZCTA: population, income, poverty, age, race/" +
      "ethnicity, and housing preset variables with margins of error and " +
      "derived rates/shares. No API key required (CENSUS_API_KEY raises rate limits).",
    inputSchema: {
      type: "object",
      properties: {
        geography: geographySchema,
        year: yearSchema,
        dataset: datasetSchema,
        categories: categoriesSchema,
        include_moe: {
          type: "boolean",
          default: true,
          description: "Include ACS margins of error (90% confidence) per metric.",
        },
      },
      required: ["geography"],
      additionalProperties: false,
    },
  },
  {
    name: "acs_compare",
    description:
      "Compare two geographies side by side on the ACS preset variables " +
      "(population, income, poverty, age, race/ethnicity, housing), with the " +
      "absolute difference and percent difference of the second vs the first. " +
      "No API key required (CENSUS_API_KEY raises rate limits).",
    inputSchema: {
      type: "object",
      properties: {
        geography_a: geographySchema,
        geography_b: geographySchema,
        label_a: { type: "string", description: "Optional display label for geography_a." },
        label_b: { type: "string", description: "Optional display label for geography_b." },
        year: yearSchema,
        dataset: datasetSchema,
        categories: categoriesSchema,
        include_moe: { type: "boolean", default: true },
      },
      required: ["geography_a", "geography_b"],
      additionalProperties: false,
    },
  },
  {
    name: "acs_variables_search",
    description:
      "Search ACS variable codes by keyword, e.g. \"median rent\", \"bachelor\", " +
      "or a code prefix like \"B25064\". Searches a bundled catalog subset " +
      "offline by default; set live:true to search the full official Census " +
      "variable catalog for the year/dataset. No API key required.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords or a variable-code prefix." },
        limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        live: {
          type: "boolean",
          default: false,
          description: "Search the full official catalog via the Census API instead of the bundled subset.",
        },
        year: yearSchema,
        dataset: datasetSchema,
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "geography_lookup",
    description:
      "Look up state/county/place FIPS codes by name (or reverse-lookup a " +
      "GEOID). Uses bundled state + major-county/place tables first; give a " +
      "state to search every county/place in it through the Census API. " +
      "No API key required.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Name or code, e.g. \"Allegheny\", \"Pittsburgh\", \"PA\", \"42003\".",
        },
        type: {
          type: "string",
          enum: ["any", "state", "county", "place"],
          default: "any",
        },
        state: {
          type: "string",
          description: "State FIPS/abbreviation/name; enables full API search of its counties/places.",
        },
        source: {
          type: "string",
          enum: ["auto", "bundled", "api"],
          default: "auto",
          description: "auto = bundled first, API when a state is given and bundled has no match.",
        },
        limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        year: yearSchema,
        dataset: datasetSchema,
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
];

/* ------------------------------------------------------------------ */
/* Argument helpers                                                    */
/* ------------------------------------------------------------------ */

function requireString(args, field) {
  const value = args?.[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new ToolError(`"${field}" is required and must be a non-empty string.`);
  }
  return value.trim();
}

function optionalInt(args, field, { min, max, fallback } = {}) {
  const value = args?.[field];
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ToolError(`"${field}" must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function optionalEnum(args, field, allowed, fallback) {
  const value = args?.[field];
  if (value === undefined || value === null) return fallback;
  if (!allowed.includes(value)) {
    throw new ToolError(`"${field}" must be one of: ${allowed.join(", ")}.`);
  }
  return value;
}

function optionalBool(args, field, fallback) {
  const value = args?.[field];
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "boolean") {
    throw new ToolError(`"${field}" must be a boolean.`);
  }
  return value;
}

function parseYearDataset(args) {
  const year = optionalInt(args, "year", { min: 2005, max: 2100, fallback: DEFAULT_YEAR });
  const dataset = optionalEnum(args, "dataset", ["acs5", "acs1"], "acs5");
  return { year, dataset };
}

function parseCategories(args) {
  const value = args?.categories;
  if (value === undefined || value === null) return [...CATEGORIES];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((c) => !CATEGORIES.includes(c))
  ) {
    throw new ToolError(
      `"categories" must be a non-empty array drawn from: ${CATEGORIES.join(", ")}.`,
    );
  }
  return [...new Set(value)];
}

/* ------------------------------------------------------------------ */
/* HTTP helper                                                         */
/* ------------------------------------------------------------------ */

/** Strip credential query parameters so keys never leak into error text. */
export function redactUrl(url) {
  try {
    const parsed = new URL(url);
    for (const param of ["api_key", "key", "token", "wskey"]) {
      if (parsed.searchParams.has(param)) parsed.searchParams.set(param, "REDACTED");
    }
    return parsed.toString();
  } catch {
    return String(url);
  }
}

async function fetchJson(url, { fetchImpl, source = "Census", timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: controller.signal,
    });
  } catch (error) {
    const reason =
      error?.name === "AbortError"
        ? `request timed out after ${timeoutMs / 1000}s`
        : error?.message || "network error";
    throw new ToolError(`${source} request failed (${reason}): ${redactUrl(url)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).slice(0, 300).trim();
    } catch {
      /* body unreadable; status alone is enough */
    }
    throw new ToolError(
      `${source} API returned HTTP ${response.status}` +
        (detail ? `: ${detail}` : "") +
        ` (${redactUrl(url)})`,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ToolError(`${source} API returned non-JSON data: ${redactUrl(url)}`);
  }
}

function censusUrl({ year, dataset, variables, forGeography, inGeography, env }) {
  const url = new URL(`https://api.census.gov/data/${year}/acs/${dataset}`);
  if (variables) url.searchParams.set("get", variables.join(","));
  if (forGeography) url.searchParams.set("for", forGeography);
  if (inGeography) url.searchParams.set("in", inGeography);
  const key = env?.CENSUS_API_KEY;
  if (typeof key === "string" && key.trim() !== "") {
    url.searchParams.set("key", key.trim());
  }
  return url;
}

const hasKey = (env) =>
  typeof env?.CENSUS_API_KEY === "string" && env.CENSUS_API_KEY.trim() !== "";

/**
 * Fetch ACS rows for one geography clause, chunking the variable list under
 * the Census API's 50-variables-per-request limit and merging by row.
 * Returns an array of record objects (header -> string value).
 */
async function fetchAcsRecords({ year, dataset, variables, forGeography, inGeography }, deps) {
  const unique = [...new Set(variables)];
  const chunks = [];
  // NAME rides along in every chunk so merged rows stay identifiable.
  const rest = unique.filter((v) => v !== "NAME");
  const perChunk = MAX_VARIABLES_PER_REQUEST - 1;
  for (let i = 0; i < rest.length; i += perChunk) {
    chunks.push(["NAME", ...rest.slice(i, i + perChunk)]);
  }
  if (chunks.length === 0) chunks.push(["NAME"]);

  const merged = [];
  for (const chunk of chunks) {
    const url = censusUrl({ year, dataset, variables: chunk, forGeography, inGeography, env: deps.env });
    const data = await fetchJson(url.toString(), { fetchImpl: deps.fetchImpl, source: "Census" });
    if (!Array.isArray(data) || data.length === 0 || !Array.isArray(data[0])) {
      throw new ToolError(
        "Census API returned no tabular data. Check the year, dataset, and geography " +
          "(acs1 has no tract/ZCTA data and only covers areas of 65,000+ people).",
      );
    }
    const [header, ...rows] = data;
    rows.forEach((row, index) => {
      const record = Object.fromEntries(
        header.map((column, i) => [column, row[i] ?? null]),
      );
      merged[index] = { ...merged[index], ...record };
    });
  }
  return merged;
}

/** ACS sentinel values for missing/suppressed data are large negatives. */
function parseAcsValue(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  if (value <= -111111111) return null; // -666666666, -888888888, -999999999, ...
  return value;
}

/* ------------------------------------------------------------------ */
/* Geography resolution                                                */
/* ------------------------------------------------------------------ */

function padCode(value, length, field) {
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw) || raw.length > length) {
    throw new ToolError(`"${field}" must be a ${length}-digit numeric code, got "${value}".`);
  }
  return raw.padStart(length, "0");
}

function stateOrThrow(value, context) {
  const state = findState(value);
  if (!state) {
    throw new ToolError(
      `Unknown state "${value}"${context ? ` (${context})` : ""}. ` +
        `Use a FIPS code ("42"), abbreviation ("PA"), or full name ("Pennsylvania").`,
    );
  }
  return state;
}

/**
 * List every county/place in a state through the Census API and return the
 * records whose name matches `name` (exact after suffix-stripping first,
 * then substring). Used for name resolution and geography_lookup.
 */
async function apiGeographySearch({ type, state, query, year, dataset }, deps) {
  const records = await fetchAcsRecords(
    {
      year,
      dataset,
      variables: ["NAME"],
      forGeography: `${type}:*`,
      inGeography: `state:${state.fips}`,
    },
    deps,
  );
  const needle = stripGeographySuffix(query, type);
  const toResult = (record) => {
    const code = record[type];
    return {
      type,
      name: String(record.NAME ?? "").split(",")[0].trim(),
      full_name: record.NAME,
      fips: code,
      state_fips: state.fips,
      state_abbr: state.abbr,
      state_name: state.name,
      geoid: `${state.fips}${code}`,
      source: "census-api",
    };
  };
  const exact = records.filter(
    (r) => stripGeographySuffix(r.NAME, type) === needle,
  );
  const pool = exact.length > 0
    ? exact
    : records.filter((r) =>
        stripGeographySuffix(r.NAME, type).includes(needle),
      );
  return pool.map(toResult);
}

async function resolveNamedCountyOrPlace(type, name, state, opts, deps) {
  const bundled =
    type === "county"
      ? findBundledCounties(name, state)
      : findBundledPlaces(name, state);
  if (bundled.length === 1) return bundled[0];
  if (bundled.length > 1 && !state) {
    throw new ToolError(
      `"${name}" matches ${type === "county" ? "counties" : "places"} in several states ` +
        `(${bundled.map((b) => b.state_abbr).join(", ")}). Add a state, e.g. "${name}, ${bundled[0].state_abbr}".`,
    );
  }
  if (!state) {
    throw new ToolError(
      `A state is required to look up the ${type} "${name}" ` +
        `(e.g. "${name}, PA"), because names repeat across states.`,
    );
  }
  const found = await apiGeographySearch({ type, state, query: name, ...opts }, deps);
  const exact = found.filter(
    (f) => stripGeographySuffix(f.name, type) === stripGeographySuffix(name, type),
  );
  const pick = exact.length === 1 ? exact[0] : found.length === 1 ? found[0] : null;
  if (!pick) {
    throw new ToolError(
      found.length === 0
        ? `No ${type} matching "${name}" in ${state.name}. Check the spelling, or use geography_lookup to search.`
        : `"${name}" matches several ${type === "county" ? "counties" : "places"} in ${state.name}: ` +
            `${found.slice(0, 8).map((f) => f.name).join("; ")}. Be more specific.`,
    );
  }
  return pick;
}

/**
 * Normalize any accepted geography input into
 * { type, name?, geoid?, state_fips?, for_geography, in_geography? }.
 * Name-based county/place inputs may call the Census API (via deps).
 */
export async function resolveGeography(input, opts = {}, deps = {}) {
  const { year = DEFAULT_YEAR, dataset = "acs5" } = opts;
  const fetchDeps = {
    fetchImpl: deps.fetchImpl ?? globalThis.fetch,
    env: deps.env ?? process.env,
  };
  const apiOpts = { year, dataset };

  if (typeof input === "string") {
    const raw = input.trim();
    if (raw === "") throw new ToolError('"geography" must not be empty.');

    // "key:value,key:value" clause form, e.g. "state:42,county:003"
    if (/^[a-z_]+:/i.test(raw) && !/^(https?):/i.test(raw)) {
      const obj = {};
      for (const part of raw.split(/[;,]/)) {
        const [key, ...rest] = part.split(":");
        const value = rest.join(":").trim();
        if (!value) continue;
        const k = key.trim().toLowerCase();
        if (k === "zip" || k === "zipcode") obj.zcta = value;
        else obj[k] = value;
      }
      if (!obj.type) {
        obj.type = obj.tract
          ? "tract"
          : obj.county
            ? "county"
            : obj.place
              ? "place"
              : obj.zcta
                ? "zcta"
                : "state";
      }
      return resolveGeography(obj, opts, deps);
    }

    if (/^(us|usa|united states|national)$/i.test(raw)) {
      return { type: "us", name: "United States", geoid: "1", for_geography: "us:1" };
    }

    // "Allegheny County, PA" / "Pittsburgh, Pennsylvania"
    const comma = raw.match(/^(.+?),\s*(.+)$/);
    if (comma) {
      const [, placeName, statePart] = comma;
      const state = stateOrThrow(statePart.trim(), `in geography "${raw}"`);
      const isCounty = /\b(county|parish|borough|census area|municipality)\b/i.test(placeName);
      const type = isCounty ? "county" : "place";
      const found = await resolveNamedCountyOrPlace(type, placeName, state, apiOpts, fetchDeps);
      return geographyFromRecord(found);
    }

    const state = findState(raw);
    if (state) return geographyFromRecord(state);

    if (/^\d{5}$/.test(raw)) {
      // A bare 5-digit code is a ZCTA; county GEOIDs need "county:42003".
      return {
        type: "zcta",
        name: `ZCTA ${raw}`,
        geoid: raw,
        zcta: raw,
        for_geography: `zip code tabulation area:${raw}`,
      };
    }
    if (/^\d{11}$/.test(raw)) return resolveGeography({ type: "tract", tract: raw }, opts, deps);
    if (/^\d{7}$/.test(raw)) return resolveGeography({ type: "place", place: raw }, opts, deps);

    // Bare names: "Washington County" (ambiguous -> helpful error) or a
    // uniquely bundled place/county name like "Pittsburgh".
    if (/\b(county|parish|borough|census area|municipality)$/i.test(raw)) {
      const found = await resolveNamedCountyOrPlace("county", raw, null, apiOpts, fetchDeps);
      return geographyFromRecord(found);
    }
    const bundledPlaces = findBundledPlaces(raw, null);
    if (bundledPlaces.length === 1) return geographyFromRecord(bundledPlaces[0]);
    if (bundledPlaces.length > 1) {
      throw new ToolError(
        `"${raw}" matches places in several states (${bundledPlaces.map((b) => b.state_abbr).join(", ")}). Add a state, e.g. "${raw}, ${bundledPlaces[0].state_abbr}".`,
      );
    }

    throw new ToolError(
      `Could not parse geography "${raw}". Try "PA", "Allegheny County, PA", ` +
        `"Pittsburgh, PA", "county:42003", "place:4261000", "tract:42003020100", or "15213" (ZCTA).`,
    );
  }

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ToolError('"geography" must be a string or an object like {type:"county",state:"PA",county:"003"}.');
  }

  const obj = { ...input };
  if (obj.geoid && !obj.type) {
    const geoid = String(obj.geoid).trim();
    obj.type = { 2: "state", 5: "county", 7: "place", 11: "tract" }[geoid.length];
    if (!obj.type) {
      throw new ToolError(`Cannot infer a geography type from GEOID "${geoid}" (length ${geoid.length}).`);
    }
    obj[obj.type === "state" ? "state" : obj.type] = geoid;
  }
  const type = optionalEnum(obj, "type", ["us", "state", "county", "place", "tract", "zcta"], undefined);
  if (!type) {
    throw new ToolError(
      '"geography.type" is required: one of us, state, county, place, tract, zcta.',
    );
  }

  if (type === "us") {
    return { type, name: "United States", geoid: "1", for_geography: "us:1" };
  }
  if (type === "zcta") {
    const zcta = padCode(obj.zcta ?? obj.geoid ?? "", 5, "geography.zcta");
    return {
      type,
      name: `ZCTA ${zcta}`,
      geoid: zcta,
      zcta,
      for_geography: `zip code tabulation area:${zcta}`,
    };
  }
  if (type === "state") {
    const state = stateOrThrow(obj.state ?? obj.geoid ?? obj.name, "geography.state");
    return geographyFromRecord(state);
  }
  if (type === "tract") {
    const rawTract = String(obj.tract ?? obj.geoid ?? "").trim();
    let state, countyCode, tractCode;
    if (/^\d{11}$/.test(rawTract)) {
      state = stateOrThrow(rawTract.slice(0, 2), "tract GEOID");
      countyCode = rawTract.slice(2, 5);
      tractCode = rawTract.slice(5);
    } else {
      if (!obj.state || !obj.county) {
        throw new ToolError(
          'A tract needs state + county + tract code, or an 11-digit tract GEOID: ' +
            '{type:"tract",state:"PA",county:"003",tract:"020100"}.',
        );
      }
      state = stateOrThrow(obj.state, "geography.state");
      countyCode = countyCodeFrom(obj.county, state);
      tractCode = padCode(rawTract, 6, "geography.tract");
    }
    return {
      type,
      name: `Census Tract ${tractCode}`,
      geoid: `${state.fips}${countyCode}${tractCode}`,
      state_fips: state.fips,
      state_abbr: state.abbr,
      county_fips: countyCode,
      tract: tractCode,
      for_geography: `tract:${tractCode}`,
      in_geography: `state:${state.fips} county:${countyCode}`,
    };
  }

  // county / place
  const rawCode = obj[type] ?? obj.geoid;
  const name = obj.name ?? (typeof rawCode === "string" && !/^\d+$/.test(rawCode.trim()) ? rawCode : undefined);
  let state = obj.state ? stateOrThrow(obj.state, "geography.state") : null;

  if (name) {
    const found = await resolveNamedCountyOrPlace(type, name, state, apiOpts, fetchDeps);
    return geographyFromRecord(found);
  }
  if (rawCode === undefined || rawCode === null || String(rawCode).trim() === "") {
    throw new ToolError(`A ${type} geography needs a "${type}" code or a "name" plus state.`);
  }
  const codeLength = type === "county" ? 3 : 5;
  const geoidLength = codeLength + 2;
  const raw = String(rawCode).trim();
  let code;
  if (/^\d+$/.test(raw) && raw.length === geoidLength) {
    const geoidState = stateOrThrow(raw.slice(0, 2), `${type} GEOID`);
    if (state && state.fips !== geoidState.fips) {
      throw new ToolError(
        `State "${obj.state}" conflicts with the state prefix of GEOID "${raw}".`,
      );
    }
    state = geoidState;
    code = raw.slice(2);
  } else {
    code = padCode(raw, codeLength, `geography.${type}`);
  }
  if (!state) {
    throw new ToolError(
      `A ${type} code needs its state too: {type:"${type}",state:"PA",${type}:"${code}"}, ` +
        `or pass the full ${geoidLength}-digit GEOID.`,
    );
  }
  return {
    type,
    geoid: `${state.fips}${code}`,
    fips: code,
    state_fips: state.fips,
    state_abbr: state.abbr,
    state_name: state.name,
    for_geography: `${type}:${code}`,
    in_geography: `state:${state.fips}`,
  };
}

function countyCodeFrom(value, state) {
  const raw = String(value).trim();
  if (/^\d{5}$/.test(raw)) {
    if (raw.slice(0, 2) !== state.fips) {
      throw new ToolError(`County GEOID "${raw}" is not in ${state.name}.`);
    }
    return raw.slice(2);
  }
  if (/^\d+$/.test(raw)) return padCode(raw, 3, "geography.county");
  const bundled = findBundledCounties(raw, state);
  if (bundled.length === 1) return bundled[0].fips;
  throw new ToolError(
    `County "${value}" needs a 3-digit FIPS code here (names resolve for ` +
      `type:"county", but a tract's parent county must be a code or bundled name).`,
  );
}

function geographyFromRecord(record) {
  if (record.type === "state") {
    return {
      type: "state",
      name: record.name,
      geoid: record.fips,
      fips: record.fips,
      state_abbr: record.abbr,
      for_geography: `state:${record.fips}`,
    };
  }
  return {
    type: record.type,
    name: record.full_name ?? `${record.name}, ${record.state_name}`,
    geoid: record.geoid,
    fips: record.fips,
    state_fips: record.state_fips,
    state_abbr: record.state_abbr,
    state_name: record.state_name,
    for_geography: `${record.type}:${record.fips}`,
    in_geography: `state:${record.state_fips}`,
  };
}

function checkDatasetGeography(dataset, geography) {
  if (dataset === "acs1" && (geography.type === "tract" || geography.type === "zcta")) {
    throw new ToolError(
      `ACS 1-year estimates are not published for ${geography.type === "tract" ? "census tracts" : "ZCTAs"}; use dataset "acs5".`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Profile construction                                                */
/* ------------------------------------------------------------------ */

const round = (value, digits = 2) =>
  value === null || value === undefined
    ? null
    : Math.round(value * 10 ** digits) / 10 ** digits;

function pct(numerator, denominator) {
  if (numerator === null || denominator === null || denominator === 0) return null;
  return round((numerator / denominator) * 100);
}

function derivedMetrics(values) {
  const v = (key) => values[key] ?? null;
  const derived = {};
  const add = (key, label, value, unit = "percent") => {
    if (value !== null && value !== undefined) {
      derived[key] = { label, value, unit };
    }
  };
  add("poverty_rate_pct", "Poverty rate (% below poverty level)", pct(v("below_poverty"), v("poverty_universe")));
  const sexTotal =
    v("total_population") ??
    (v("male_population") !== null && v("female_population") !== null
      ? v("male_population") + v("female_population")
      : null);
  add("female_share_pct", "Female share of population", pct(v("female_population"), sexTotal));
  add("male_share_pct", "Male share of population", pct(v("male_population"), sexTotal));
  for (const [key, label] of [
    ["white_alone", "White alone share"],
    ["black_alone", "Black or African American alone share"],
    ["aian_alone", "American Indian and Alaska Native alone share"],
    ["asian_alone", "Asian alone share"],
    ["nhpi_alone", "Native Hawaiian and Other Pacific Islander alone share"],
    ["other_race_alone", "Some other race alone share"],
    ["two_or_more_races", "Two or more races share"],
  ]) {
    add(`${key}_pct`, label, pct(v(key), v("race_universe")));
  }
  add("hispanic_or_latino_pct", "Hispanic or Latino share (any race)", pct(v("hispanic_or_latino"), v("hispanic_universe")));
  add("owner_occupied_pct", "Owner-occupied share of occupied units", pct(v("owner_occupied"), v("occupied_housing_units")));
  add("renter_occupied_pct", "Renter-occupied share of occupied units", pct(v("renter_occupied"), v("occupied_housing_units")));
  add("vacancy_rate_pct", "Vacant share of all housing units", pct(
    v("total_housing_units") !== null && v("occupied_housing_units") !== null
      ? v("total_housing_units") - v("occupied_housing_units")
      : null,
    v("total_housing_units"),
  ));
  return derived;
}

async function buildProfile(geographyInput, { year, dataset, categories, includeMoe }, deps) {
  const geography = await resolveGeography(geographyInput, { year, dataset }, deps);
  checkDatasetGeography(dataset, geography);
  const metrics = presetMetrics(categories);
  const variables = metrics.flatMap((m) =>
    includeMoe ? [m.variable, m.variable.replace(/E$/, "M")] : [m.variable],
  );
  const records = await fetchAcsRecords(
    {
      year,
      dataset,
      variables,
      forGeography: geography.for_geography,
      inGeography: geography.in_geography,
    },
    deps,
  );
  if (records.length === 0) {
    throw new ToolError(
      `Census API returned no row for ${geography.for_geography}` +
        `${geography.in_geography ? ` in ${geography.in_geography}` : ""} ` +
        `(${year} ACS ${dataset === "acs5" ? "5-year" : "1-year"}). ` +
        "The geography may not exist in that vintage, or acs1 may not cover it (65,000+ population only).",
    );
  }
  const record = records[0];
  const values = {};
  const metricOut = {};
  for (const metric of metrics) {
    const value = parseAcsValue(record[metric.variable]);
    values[metric.key] = value;
    metricOut[metric.key] = {
      label: metric.label,
      category: metric.category,
      variable: metric.variable,
      unit: metric.unit,
      value,
      ...(includeMoe
        ? { margin_of_error: parseAcsValue(record[metric.variable.replace(/E$/, "M")]) }
        : {}),
    };
  }
  const name = record.NAME ?? geography.name ?? geography.geoid;
  const population = values.total_population;
  return {
    source: "U.S. Census Bureau, American Community Survey",
    year,
    dataset: `acs/${dataset}`,
    authenticated: hasKey(deps.env),
    geography: { ...geography, name },
    categories,
    headline:
      `${name} — ACS ${year} ${dataset === "acs5" ? "5-year" : "1-year"} profile` +
      (population !== null && population !== undefined
        ? `, population ${population.toLocaleString("en-US")}`
        : ""),
    metrics: metricOut,
    derived: derivedMetrics(values),
    notes: [
      "Estimates are survey-based; margins of error are at 90% confidence.",
      "Derived rates/shares are computed from point estimates; their margins of error are not propagated.",
      ...(geography.type === "zcta"
        ? ["ZCTAs approximate ZIP Code areas and do not match USPS ZIP boundaries exactly."]
        : []),
      ...(dataset === "acs5"
        ? ["5-year estimates pool 60 months of survey data; they are period estimates, not a single-year snapshot."]
        : []),
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Handlers                                                            */
/* ------------------------------------------------------------------ */

async function acsProfile(args, deps) {
  if (args?.geography === undefined || args?.geography === null) {
    throw new ToolError('"geography" is required, e.g. "Pittsburgh, PA", "county:42003", or {type:"state",state:"PA"}.');
  }
  const { year, dataset } = parseYearDataset(args);
  return buildProfile(
    args.geography,
    {
      year,
      dataset,
      categories: parseCategories(args),
      includeMoe: optionalBool(args, "include_moe", true),
    },
    deps,
  );
}

async function acsCompare(args, deps) {
  for (const field of ["geography_a", "geography_b"]) {
    if (args?.[field] === undefined || args?.[field] === null) {
      throw new ToolError(`"${field}" is required.`);
    }
  }
  const { year, dataset } = parseYearDataset(args);
  const options = {
    year,
    dataset,
    categories: parseCategories(args),
    includeMoe: optionalBool(args, "include_moe", true),
  };
  const [a, b] = await Promise.all([
    buildProfile(args.geography_a, options, deps),
    buildProfile(args.geography_b, options, deps),
  ]);
  const labelA = typeof args.label_a === "string" && args.label_a.trim() ? args.label_a.trim() : a.geography.name;
  const labelB = typeof args.label_b === "string" && args.label_b.trim() ? args.label_b.trim() : b.geography.name;

  const rows = [];
  const pushRow = (key, label, category, unit, valueA, valueB, extra = {}) => {
    const difference =
      valueA === null || valueB === null ? null : round(valueB - valueA);
    const percentDifference =
      valueA === null || valueB === null || valueA === 0
        ? null
        : round(((valueB - valueA) / Math.abs(valueA)) * 100);
    rows.push({
      metric: key,
      label,
      category,
      unit,
      a: valueA,
      b: valueB,
      difference_b_minus_a: difference,
      percent_difference: percentDifference,
      higher: difference === null || difference === 0 ? (difference === 0 ? "equal" : null) : difference > 0 ? "b" : "a",
      ...extra,
    });
  };
  for (const key of Object.keys(a.metrics)) {
    const ma = a.metrics[key];
    const mb = b.metrics[key];
    pushRow(key, ma.label, ma.category, ma.unit, ma.value, mb?.value ?? null, {
      variable: ma.variable,
      ...(options.includeMoe
        ? { margin_of_error_a: ma.margin_of_error, margin_of_error_b: mb?.margin_of_error ?? null }
        : {}),
    });
  }
  for (const key of Object.keys(a.derived)) {
    const da = a.derived[key];
    pushRow(key, da.label, "derived", da.unit, da.value, b.derived[key]?.value ?? null);
  }

  return {
    source: "U.S. Census Bureau, American Community Survey",
    year,
    dataset: `acs/${dataset}`,
    authenticated: hasKey(deps.env),
    a: { label: labelA, geography: a.geography },
    b: { label: labelB, geography: b.geography },
    headline: `${labelB} vs ${labelA} — ACS ${year} ${dataset === "acs5" ? "5-year" : "1-year"} (percent_difference is relative to ${labelA})`,
    comparison: rows,
    notes: [
      "percent_difference = (b - a) / |a| * 100; null when a is 0 or either value is missing.",
      "For percent-unit rows, difference_b_minus_a is in percentage points.",
      ...a.notes,
    ],
  };
}

async function acsVariablesSearch(args, deps) {
  const query = requireString(args, "query");
  const limit = optionalInt(args, "limit", { min: 1, max: 100, fallback: 20 });
  const live = optionalBool(args, "live", false);
  const { year, dataset } = parseYearDataset(args);

  if (!live) {
    const { total_matches, results } = searchCatalog(BUNDLED_CATALOG, query, limit);
    return {
      source: "Bundled ACS variable catalog subset (offline)",
      query,
      catalog_size: BUNDLED_CATALOG.length,
      total_matches,
      results,
      note: "Subset only — pass live:true to search the full official catalog for a year/dataset.",
    };
  }

  const url = new URL(`https://api.census.gov/data/${year}/acs/${dataset}/variables.json`);
  const key = deps.env?.CENSUS_API_KEY;
  if (typeof key === "string" && key.trim() !== "") url.searchParams.set("key", key.trim());
  const data = await fetchJson(url.toString(), { fetchImpl: deps.fetchImpl, source: "Census" });
  const variables = data?.variables;
  if (!variables || typeof variables !== "object") {
    throw new ToolError(`Census variable catalog for ${year} acs/${dataset} had an unexpected shape.`);
  }
  const entries = Object.entries(variables)
    .filter(([code]) => code !== "NAME" && code !== "GEO_ID")
    .map(([code, meta]) => ({
      code,
      label: meta?.label ?? "",
      concept: meta?.concept ?? "",
      group: meta?.group ?? code.split("_")[0],
      ...(meta?.attributes ? { attributes: meta.attributes } : {}),
    }));
  const { total_matches, results } = searchCatalog(entries, query, limit);
  return {
    source: "U.S. Census Bureau variable catalog (live)",
    query,
    year,
    dataset: `acs/${dataset}`,
    authenticated: hasKey(deps.env),
    catalog_size: entries.length,
    total_matches,
    results,
  };
}

async function geographyLookup(args, deps) {
  const query = requireString(args, "query");
  const type = optionalEnum(args, "type", ["any", "state", "county", "place"], "any");
  const source = optionalEnum(args, "source", ["auto", "bundled", "api"], "auto");
  const limit = optionalInt(args, "limit", { min: 1, max: 100, fallback: 20 });
  const { year, dataset } = parseYearDataset(args);
  const state = args?.state ? stateOrThrow(args.state, "state") : null;

  if (source === "api" && !state) {
    throw new ToolError(
      '"source":"api" needs a "state" to search within, e.g. {query:"Allegheny",type:"county",state:"PA",source:"api"}.',
    );
  }

  let results = [];
  let usedSource = "bundled";
  if (source !== "api") {
    results = searchBundled(query, { type, state, limit }).map((r) => ({
      ...r,
      source: "bundled",
    }));
  }
  const wantsApi =
    state &&
    type !== "state" &&
    (source === "api" || (source === "auto" && results.length === 0));
  if (wantsApi) {
    const types = type === "any" ? ["county", "place"] : [type];
    const apiResults = (
      await Promise.all(
        types.map((t) => apiGeographySearch({ type: t, state, query, year, dataset }, deps)),
      )
    ).flat();
    results = apiResults.slice(0, limit);
    usedSource = "census-api";
  }

  return {
    source: usedSource === "bundled" ? "Bundled geography tables" : "U.S. Census Bureau API",
    query,
    type,
    ...(state ? { state: { fips: state.fips, abbr: state.abbr, name: state.name } } : {}),
    bundled_coverage: {
      states: STATES.length,
      counties: COUNTIES.length,
      places: PLACES.length,
    },
    total: results.length,
    results,
    ...(results.length === 0
      ? {
          hint: state
            ? `No match in ${state.name}. Check the spelling or try a shorter query.`
            : "No bundled match. Add a state to search every county/place in it via the Census API, e.g. {query:\"…\",state:\"PA\"}.",
        }
      : {}),
  };
}

const HANDLERS = {
  acs_profile: acsProfile,
  acs_compare: acsCompare,
  acs_variables_search: acsVariablesSearch,
  geography_lookup: geographyLookup,
};

export const TOOL_NAMES = Object.keys(HANDLERS);

/**
 * Invoke a tool by name.
 *
 * @param {string} name
 * @param {object} [args]
 * @param {{fetchImpl?: typeof fetch, env?: Record<string,string|undefined>}} [deps]
 * @returns {Promise<object>} JSON-serializable result
 * @throws {ToolError} on validation or upstream API errors
 */
export async function callTool(name, args = {}, deps = {}) {
  const handler = HANDLERS[name];
  if (!handler) {
    throw new ToolError(
      `Unknown tool "${name}". Available tools: ${TOOL_NAMES.join(", ")}.`,
    );
  }
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new ToolError("No fetch implementation available; Node.js 18+ is required.");
  }
  return handler(args ?? {}, { fetchImpl, env: deps.env ?? process.env });
}

/* ------------------------------------------------------------------ */
/* Library API (camelCase)                                             */
/* ------------------------------------------------------------------ */

/**
 * Create a client with bound fetch/env, for library (non-MCP) use:
 *
 *   const census = createClient({ env: { CENSUS_API_KEY: "..." } });
 *   const profile = await census.acsProfile({ geography: "Pittsburgh, PA" });
 */
export function createClient(deps = {}) {
  const bound = {
    fetchImpl: deps.fetchImpl ?? globalThis.fetch,
    env: deps.env ?? process.env,
  };
  if (typeof bound.fetchImpl !== "function") {
    throw new ToolError("No fetch implementation available; Node.js 18+ is required.");
  }
  return {
    acsProfile: (args) => acsProfile(args ?? {}, bound),
    acsCompare: (args) => acsCompare(args ?? {}, bound),
    acsVariablesSearch: (args) => acsVariablesSearch(args ?? {}, bound),
    geographyLookup: (args) => geographyLookup(args ?? {}, bound),
    resolveGeography: (input, opts) => resolveGeography(input, opts, bound),
    callTool: (name, args) => callTool(name, args, bound),
  };
}

export { CATEGORIES, PRESET_VARIABLES, BUNDLED_CATALOG };
