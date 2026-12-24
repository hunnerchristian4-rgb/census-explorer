/**
 * Bundled geography reference data + name/FIPS resolution helpers.
 *
 * Bundled: every state (incl. DC and Puerto Rico), 100+ major counties, and
 * a short list of large places. Anything else is resolved through the Census
 * API itself (see tools.js: `geography_lookup` with a state, or a
 * "Name, ST" geography passed to `acs_profile`), so the bundle is a fast
 * path, not a limit.
 */

// [FIPS, USPS abbreviation, name]
export const STATES = [
  ["01", "AL", "Alabama"], ["02", "AK", "Alaska"], ["04", "AZ", "Arizona"],
  ["05", "AR", "Arkansas"], ["06", "CA", "California"], ["08", "CO", "Colorado"],
  ["09", "CT", "Connecticut"], ["10", "DE", "Delaware"],
  ["11", "DC", "District of Columbia"], ["12", "FL", "Florida"],
  ["13", "GA", "Georgia"], ["15", "HI", "Hawaii"], ["16", "ID", "Idaho"],
  ["17", "IL", "Illinois"], ["18", "IN", "Indiana"], ["19", "IA", "Iowa"],
  ["20", "KS", "Kansas"], ["21", "KY", "Kentucky"], ["22", "LA", "Louisiana"],
  ["23", "ME", "Maine"], ["24", "MD", "Maryland"], ["25", "MA", "Massachusetts"],
  ["26", "MI", "Michigan"], ["27", "MN", "Minnesota"], ["28", "MS", "Mississippi"],
  ["29", "MO", "Missouri"], ["30", "MT", "Montana"], ["31", "NE", "Nebraska"],
  ["32", "NV", "Nevada"], ["33", "NH", "New Hampshire"], ["34", "NJ", "New Jersey"],
  ["35", "NM", "New Mexico"], ["36", "NY", "New York"], ["37", "NC", "North Carolina"],
  ["38", "ND", "North Dakota"], ["39", "OH", "Ohio"], ["40", "OK", "Oklahoma"],
  ["41", "OR", "Oregon"], ["42", "PA", "Pennsylvania"], ["44", "RI", "Rhode Island"],
  ["45", "SC", "South Carolina"], ["46", "SD", "South Dakota"], ["47", "TN", "Tennessee"],
  ["48", "TX", "Texas"], ["49", "UT", "Utah"], ["50", "VT", "Vermont"],
  ["51", "VA", "Virginia"], ["53", "WA", "Washington"], ["54", "WV", "West Virginia"],
  ["55", "WI", "Wisconsin"], ["56", "WY", "Wyoming"], ["72", "PR", "Puerto Rico"],
].map(([fips, abbr, name]) => ({ type: "state", fips, abbr, name, geoid: fips }));

// [state abbreviation, 3-digit county FIPS, county name without suffix]
// A subset of large / commonly queried counties (incl. independent cities
// and other county-equivalents). Full coverage comes from the Census API.
export const COUNTIES = [
  ["PA", "003", "Allegheny"], ["PA", "101", "Philadelphia"], ["PA", "091", "Montgomery"],
  ["PA", "045", "Delaware"], ["PA", "017", "Bucks"], ["PA", "029", "Chester"],
  ["PA", "071", "Lancaster"], ["PA", "133", "York"], ["PA", "043", "Dauphin"],
  ["PA", "077", "Lehigh"], ["PA", "095", "Northampton"], ["PA", "019", "Butler"],
  ["PA", "125", "Washington"], ["PA", "129", "Westmoreland"], ["PA", "049", "Erie"],
  ["SC", "023", "Chester"], ["SC", "019", "Charleston"], ["SC", "045", "Greenville"],
  ["SC", "079", "Richland"], ["SC", "051", "Horry"],
  ["NY", "047", "Kings"], ["NY", "081", "Queens"], ["NY", "061", "New York"],
  ["NY", "005", "Bronx"], ["NY", "085", "Richmond"], ["NY", "103", "Suffolk"],
  ["NY", "059", "Nassau"], ["NY", "029", "Erie"], ["NY", "055", "Monroe"],
  ["NY", "001", "Albany"], ["NY", "119", "Westchester"],
  ["CA", "037", "Los Angeles"], ["CA", "073", "San Diego"], ["CA", "059", "Orange"],
  ["CA", "065", "Riverside"], ["CA", "071", "San Bernardino"], ["CA", "085", "Santa Clara"],
  ["CA", "001", "Alameda"], ["CA", "067", "Sacramento"], ["CA", "013", "Contra Costa"],
  ["CA", "075", "San Francisco"], ["CA", "019", "Fresno"], ["CA", "111", "Ventura"],
  ["TX", "201", "Harris"], ["TX", "113", "Dallas"], ["TX", "439", "Tarrant"],
  ["TX", "029", "Bexar"], ["TX", "453", "Travis"], ["TX", "141", "El Paso"],
  ["TX", "157", "Fort Bend"], ["TX", "339", "Montgomery"], ["TX", "121", "Denton"],
  ["IL", "031", "Cook"], ["IL", "043", "DuPage"], ["IL", "097", "Lake"], ["IL", "197", "Will"],
  ["FL", "086", "Miami-Dade"], ["FL", "011", "Broward"], ["FL", "099", "Palm Beach"],
  ["FL", "057", "Hillsborough"], ["FL", "095", "Orange"], ["FL", "031", "Duval"],
  ["FL", "103", "Pinellas"], ["FL", "071", "Lee"],
  ["AZ", "013", "Maricopa"], ["AZ", "019", "Pima"],
  ["WA", "033", "King"], ["WA", "053", "Pierce"], ["WA", "061", "Snohomish"],
  ["OH", "035", "Cuyahoga"], ["OH", "049", "Franklin"], ["OH", "061", "Hamilton"],
  ["OH", "153", "Summit"], ["OH", "113", "Montgomery"],
  ["GA", "121", "Fulton"], ["GA", "089", "DeKalb"], ["GA", "063", "Cobb"],
  ["GA", "135", "Gwinnett"], ["GA", "051", "Chatham"],
  ["NC", "119", "Mecklenburg"], ["NC", "183", "Wake"], ["NC", "081", "Guilford"],
  ["MI", "163", "Wayne"], ["MI", "125", "Oakland"], ["MI", "099", "Macomb"],
  ["NJ", "013", "Essex"], ["NJ", "017", "Hudson"], ["NJ", "003", "Bergen"],
  ["NJ", "023", "Middlesex"], ["NJ", "025", "Monmouth"],
  ["VA", "059", "Fairfax"], ["VA", "013", "Arlington"], ["VA", "760", "Richmond city"],
  ["VA", "710", "Norfolk city"], ["VA", "810", "Virginia Beach city"],
  ["MD", "510", "Baltimore city"], ["MD", "005", "Baltimore"], ["MD", "031", "Montgomery"],
  ["MD", "033", "Prince George's"], ["MD", "003", "Anne Arundel"],
  ["CO", "031", "Denver"], ["CO", "005", "Arapahoe"], ["CO", "059", "Jefferson"],
  ["CO", "001", "Adams"], ["CO", "035", "Douglas"],
  ["MA", "025", "Suffolk"], ["MA", "017", "Middlesex"], ["MA", "027", "Worcester"],
  ["MN", "053", "Hennepin"], ["MN", "123", "Ramsey"],
  ["WI", "079", "Milwaukee"], ["WI", "025", "Dane"],
  ["MO", "510", "St. Louis city"], ["MO", "189", "St. Louis"], ["MO", "095", "Jackson"],
  ["TN", "037", "Davidson"], ["TN", "157", "Shelby"], ["TN", "093", "Knox"],
  ["IN", "097", "Marion"], ["IN", "089", "Lake"],
  ["OK", "109", "Oklahoma"], ["OK", "143", "Tulsa"],
  ["KY", "111", "Jefferson"], ["KY", "067", "Fayette"],
  ["AL", "073", "Jefferson"], ["AL", "097", "Mobile"],
  ["LA", "071", "Orleans"], ["LA", "033", "East Baton Rouge"], ["LA", "051", "Jefferson"],
  ["OR", "051", "Multnomah"], ["OR", "067", "Washington"],
  ["UT", "035", "Salt Lake"], ["UT", "049", "Utah"],
  ["NV", "003", "Clark"], ["NV", "031", "Washoe"],
  ["NM", "001", "Bernalillo"], ["NE", "055", "Douglas"],
  ["KS", "091", "Johnson"], ["KS", "173", "Sedgwick"],
  ["IA", "153", "Polk"], ["AR", "119", "Pulaski"], ["MS", "049", "Hinds"],
  ["WV", "039", "Kanawha"], ["ID", "001", "Ada"], ["HI", "003", "Honolulu"],
  ["AK", "020", "Anchorage"], ["ME", "005", "Cumberland"],
  ["NH", "011", "Hillsborough"], ["VT", "007", "Chittenden"],
  ["RI", "007", "Providence"], ["CT", "003", "Hartford"], ["CT", "009", "New Haven"],
  ["DE", "003", "New Castle"], ["DC", "001", "District of Columbia"],
  ["MT", "111", "Yellowstone"], ["WY", "021", "Laramie"],
  ["SD", "099", "Minnehaha"], ["ND", "017", "Cass"],
].map(([abbr, fips, name]) => {
  const state = STATES.find((s) => s.abbr === abbr);
  return {
    type: "county",
    name,
    fips,
    state_fips: state.fips,
    state_abbr: abbr,
    state_name: state.name,
    geoid: `${state.fips}${fips}`,
  };
});

// [state abbreviation, 5-digit place FIPS, place name without suffix]
export const PLACES = [
  ["PA", "61000", "Pittsburgh"], ["PA", "60000", "Philadelphia"],
  ["NY", "51000", "New York"], ["NY", "11000", "Buffalo"],
  ["CA", "44000", "Los Angeles"], ["CA", "66000", "San Diego"],
  ["CA", "68000", "San Jose"], ["CA", "67000", "San Francisco"],
  ["CA", "27000", "Fresno"], ["CA", "64000", "Sacramento"],
  ["IL", "14000", "Chicago"], ["TX", "35000", "Houston"],
  ["TX", "19000", "Dallas"], ["TX", "65000", "San Antonio"],
  ["TX", "05000", "Austin"], ["TX", "27000", "Fort Worth"],
  ["AZ", "55000", "Phoenix"], ["AZ", "46000", "Mesa"], ["AZ", "77000", "Tucson"],
  ["FL", "45000", "Miami"], ["FL", "35000", "Jacksonville"],
  ["FL", "71000", "Tampa"], ["FL", "53000", "Orlando"],
  ["WA", "63000", "Seattle"], ["CO", "20000", "Denver"],
  ["MA", "07000", "Boston"], ["DC", "50000", "Washington"],
  ["TN", "48000", "Nashville-Davidson metropolitan government (balance)"],
  ["TN", "40000", "Memphis"], ["OR", "59000", "Portland"],
  ["NV", "40000", "Las Vegas"], ["MI", "22000", "Detroit"],
  ["MN", "43000", "Minneapolis"], ["OH", "18000", "Columbus"],
  ["OH", "16000", "Cleveland"], ["OH", "15000", "Cincinnati"],
  ["GA", "04000", "Atlanta"], ["NC", "12000", "Charlotte"],
  ["NC", "55000", "Raleigh"], ["SC", "16000", "Charleston"],
 ["MD", "04000", "Baltimore"],
  ["MO", "65000", "St. Louis"], ["MO", "38000", "Kansas City"],
].map(([abbr, fips, name]) => {
  const state = STATES.find((s) => s.abbr === abbr);
  return {
    type: "place",
    name,
    fips,
    state_fips: state.fips,
    state_abbr: abbr,
    state_name: state.name,
    geoid: `${state.fips}${fips}`,
  };
});

/** Normalize a name for matching: lowercase, strip punctuation/suffixes. */
export function normalizeName(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const COUNTY_SUFFIX =
  /\s+(county|parish|borough|census area|municipality|city and borough|city)$/i;
const PLACE_SUFFIX =
  /\s+(city|town|village|borough|municipality|cdp|comunidad|zona urbana)$/i;

/** "Allegheny County" -> "allegheny"; "Pittsburgh city" -> "pittsburgh". */
export function stripGeographySuffix(name, type) {
  const cleaned = String(name ?? "").split(",")[0].trim();
  return normalizeName(
    cleaned.replace(type === "place" ? PLACE_SUFFIX : COUNTY_SUFFIX, ""),
  );
}

/**
 * Resolve a state given as FIPS ("42"), abbreviation ("PA"), or name
 * ("Pennsylvania", case-insensitive). Returns the state record or null.
 */
export function findState(value) {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (/^\d{1,2}$/.test(raw)) {
    return STATES.find((s) => s.fips === raw.padStart(2, "0")) ?? null;
  }
  const upper = raw.toUpperCase();
  return (
    STATES.find((s) => s.abbr === upper) ??
    STATES.find((s) => normalizeName(s.name) === normalizeName(raw)) ??
    null
  );
}

/** Bundled counties matching a name (optionally within one state). */
export function findBundledCounties(name, state) {
  const needle = stripGeographySuffix(name, "county");
  return COUNTIES.filter(
    (c) =>
      stripGeographySuffix(c.name, "county") === needle &&
      (!state || c.state_fips === state.fips),
  );
}

/** Bundled places matching a name (optionally within one state). */
export function findBundledPlaces(name, state) {
  const needle = stripGeographySuffix(name, "place");
  return PLACES.filter(
    (p) =>
      stripGeographySuffix(p.name, "place") === needle &&
      (!state || p.state_fips === state.fips),
  );
}

/** Substring search over the bundled states/counties/places. */
export function searchBundled(query, { type = "any", state, limit = 20 } = {}) {
  const needle = normalizeName(query);
  const exactState = findState(query);
  const pools = [];
  if (type === "any" || type === "state") {
    pools.push(
      STATES.filter(
        (s) =>
          s === exactState ||
          normalizeName(s.name).includes(needle) ||
          s.abbr.toLowerCase() === needle ||
          s.fips === needle,
      ),
    );
  }
  if (type === "any" || type === "county") {
    pools.push(
      COUNTIES.filter(
        (c) =>
          (!state || c.state_fips === state.fips) &&
          (normalizeName(c.name).includes(needle) || c.geoid === needle),
      ),
    );
  }
  if (type === "any" || type === "place") {
    pools.push(
      PLACES.filter(
        (p) =>
          (!state || p.state_fips === state.fips) &&
          (normalizeName(p.name).includes(needle) || p.geoid === needle),
      ),
    );
  }
  return pools.flat().slice(0, limit);
}
