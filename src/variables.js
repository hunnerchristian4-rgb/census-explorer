/**
 * ACS preset variables + a bundled variable catalog subset.
 *
 * Presets cover the six profile categories: population, income, poverty,
 * age, race, housing. Every estimate variable `...E` has a margin-of-error
 * twin `...M`; profiles fetch both (chunked under the Census API's
 * 50-variable-per-request limit) unless `include_moe: false`.
 *
 * The bundled catalog is a curated subset for offline `acs_variables_search`.
 * Pass `live: true` there to search the full official catalog instead
 * (https://api.census.gov/data/{year}/acs/acs5/variables.json).
 */

export const CATEGORIES = [
  "population",
  "income",
  "poverty",
  "age",
  "race",
  "housing",
];

/**
 * key: stable machine name used in profile/compare output
 * variable: ACS estimate variable code
 * unit: "people" | "households" | "housing units" | "usd" | "years" | "rooms"
 */
export const PRESET_VARIABLES = {
  population: [
    { key: "total_population", label: "Total population", variable: "B01003_001E", unit: "people" },
  ],
  income: [
    { key: "median_household_income", label: "Median household income", variable: "B19013_001E", unit: "usd" },
    { key: "per_capita_income", label: "Per capita income", variable: "B19301_001E", unit: "usd" },
  ],
  poverty: [
    { key: "poverty_universe", label: "Population for whom poverty status is determined", variable: "B17001_001E", unit: "people" },
    { key: "below_poverty", label: "Income below poverty level (past 12 months)", variable: "B17001_002E", unit: "people" },
  ],
  age: [
    { key: "median_age", label: "Median age", variable: "B01002_001E", unit: "years" },
    { key: "male_population", label: "Male population", variable: "B01001_002E", unit: "people" },
    { key: "female_population", label: "Female population", variable: "B01001_026E", unit: "people" },
  ],
  race: [
    { key: "race_universe", label: "Total population (race table universe)", variable: "B02001_001E", unit: "people" },
    { key: "white_alone", label: "White alone", variable: "B02001_002E", unit: "people" },
    { key: "black_alone", label: "Black or African American alone", variable: "B02001_003E", unit: "people" },
    { key: "aian_alone", label: "American Indian and Alaska Native alone", variable: "B02001_004E", unit: "people" },
    { key: "asian_alone", label: "Asian alone", variable: "B02001_005E", unit: "people" },
    { key: "nhpi_alone", label: "Native Hawaiian and Other Pacific Islander alone", variable: "B02001_006E", unit: "people" },
    { key: "other_race_alone", label: "Some other race alone", variable: "B02001_007E", unit: "people" },
    { key: "two_or_more_races", label: "Two or more races", variable: "B02001_008E", unit: "people" },
    { key: "hispanic_universe", label: "Total population (Hispanic origin table universe)", variable: "B03003_001E", unit: "people" },
    { key: "hispanic_or_latino", label: "Hispanic or Latino (of any race)", variable: "B03003_003E", unit: "people" },
  ],
  housing: [
    { key: "total_housing_units", label: "Total housing units", variable: "B25001_001E", unit: "housing units" },
    { key: "occupied_housing_units", label: "Occupied housing units", variable: "B25003_001E", unit: "housing units" },
    { key: "owner_occupied", label: "Owner-occupied housing units", variable: "B25003_002E", unit: "housing units" },
    { key: "renter_occupied", label: "Renter-occupied housing units", variable: "B25003_003E", unit: "housing units" },
    { key: "median_gross_rent", label: "Median gross rent", variable: "B25064_001E", unit: "usd" },
    { key: "median_home_value", label: "Median home value (owner-occupied)", variable: "B25077_001E", unit: "usd" },
    { key: "average_household_size", label: "Average household size (occupied units)", variable: "B25010_001E", unit: "people" },
  ],
};

/** Flat list of preset metrics for the requested categories, in order. */
export function presetMetrics(categories = CATEGORIES) {
  return categories.flatMap((category) =>
    PRESET_VARIABLES[category].map((metric) => ({ ...metric, category })),
  );
}

// Bundled catalog subset: [code, label, concept]. Preset variables are added
// automatically below, so this list only carries common extras. Labels are
// shortened forms of the official ACS labels; use live search for exact text.
const EXTRA_CATALOG = [
  ["B01001_001E", "Total population (sex by age universe)", "Sex by Age"],
  ["B01002_002E", "Median age, male", "Median Age by Sex"],
  ["B01002_003E", "Median age, female", "Median Age by Sex"],
  ["B11001_001E", "Total households", "Household Type (Including Living Alone)"],
  ["B11001_002E", "Family households", "Household Type (Including Living Alone)"],
  ["B11001_007E", "Nonfamily households", "Household Type (Including Living Alone)"],
  ["B15003_001E", "Population 25 years and over", "Educational Attainment"],
  ["B15003_017E", "Regular high school diploma", "Educational Attainment"],
  ["B15003_018E", "GED or alternative credential", "Educational Attainment"],
  ["B15003_021E", "Associate's degree", "Educational Attainment"],
  ["B15003_022E", "Bachelor's degree", "Educational Attainment"],
  ["B15003_023E", "Master's degree", "Educational Attainment"],
  ["B15003_024E", "Professional school degree", "Educational Attainment"],
  ["B15003_025E", "Doctorate degree", "Educational Attainment"],
  ["B17001_031E", "Income at or above poverty level", "Poverty Status by Sex by Age"],
  ["B19001_001E", "Total households (income table universe)", "Household Income"],
  ["B19113_001E", "Median family income", "Median Family Income"],
  ["B23025_001E", "Population 16 years and over", "Employment Status"],
  ["B23025_002E", "In labor force", "Employment Status"],
  ["B23025_004E", "Employed (civilian labor force)", "Employment Status"],
  ["B23025_005E", "Unemployed (civilian labor force)", "Employment Status"],
  ["B23025_007E", "Not in labor force", "Employment Status"],
  ["B25002_001E", "Total housing units (occupancy table)", "Occupancy Status"],
  ["B25002_002E", "Occupied housing units (occupancy table)", "Occupancy Status"],
  ["B25002_003E", "Vacant housing units", "Occupancy Status"],
  ["B25018_001E", "Median number of rooms", "Median Number of Rooms"],
  ["B25035_001E", "Median year structure built", "Median Year Structure Built"],
  ["B25058_001E", "Median contract rent", "Median Contract Rent"],
  ["B25071_001E", "Median gross rent as a percentage of household income", "Gross Rent as a Percentage of Household Income"],
  ["B25088_001E", "Median selected monthly owner costs (with mortgage)", "Median Selected Monthly Owner Costs"],
  ["B05002_001E", "Total population (place of birth universe)", "Place of Birth by Nativity and Citizenship"],
  ["B05002_002E", "Native-born population", "Place of Birth by Nativity and Citizenship"],
  ["B05002_013E", "Foreign-born population", "Place of Birth by Nativity and Citizenship"],
  ["B05002_014E", "Foreign-born, naturalized U.S. citizen", "Place of Birth by Nativity and Citizenship"],
  ["B05002_015E", "Foreign-born, not a U.S. citizen", "Place of Birth by Nativity and Citizenship"],
  ["B21001_001E", "Civilian population 18 years and over", "Veteran Status by Sex by Age"],
  ["B21001_002E", "Veterans", "Veteran Status by Sex by Age"],
  ["B08013_001E", "Aggregate travel time to work (minutes)", "Aggregate Travel Time to Work"],
  ["B08301_001E", "Workers 16 years and over", "Means of Transportation to Work"],
  ["B13016_001E", "Women 15 to 50 years (fertility universe)", "Fertility by Age"],
  ["B14001_001E", "Population 3 years and over (school enrollment universe)", "School Enrollment by Level"],
  ["B16001_001E", "Population 5 years and over (language universe)", "Language Spoken at Home"],
  ["B18101_001E", "Total civilian noninstitutionalized population (disability universe)", "Sex by Age by Disability Status"],
  ["B27001_001E", "Total civilian noninstitutionalized population (health insurance universe)", "Health Insurance Coverage by Sex by Age"],
  ["B28002_001E", "Total households (internet table universe)", "Presence and Types of Internet Subscriptions"],
  ["B28002_004E", "Households with a broadband Internet subscription", "Presence and Types of Internet Subscriptions"],
  ["B12001_001E", "Population 15 years and over (marital status universe)", "Sex by Marital Status"],
  ["B12001_004E", "Now married, except separated (male)", "Sex by Marital Status"],
  ["B20017_001E", "Median earnings for workers", "Median Earnings by Sex"],
  ["B24010_001E", "Civilian employed population 16 years and over", "Sex by Occupation"],
  ["B25024_001E", "Total housing units (units-in-structure table)", "Units in Structure"],
  ["B25024_002E", "1-unit detached housing units", "Units in Structure"],
  ["B25034_001E", "Total housing units (year-built table)", "Year Structure Built"],
  ["B25040_001E", "Total occupied housing units (heating fuel table)", "House Heating Fuel"],
  ["B25044_001E", "Total occupied housing units (vehicles table)", "Tenure by Vehicles Available"],
  ["B25044_003E", "Owner-occupied, no vehicle available", "Tenure by Vehicles Available"],
  ["B25044_010E", "Renter-occupied, no vehicle available", "Tenure by Vehicles Available"],
];

export const BUNDLED_CATALOG = [
  ...presetMetrics().map((m) => ({
    code: m.variable,
    label: m.label,
    concept: `Preset profile category: ${m.category}`,
    group: m.variable.split("_")[0],
    preset_key: m.key,
    category: m.category,
  })),
  ...EXTRA_CATALOG.map(([code, label, concept]) => ({
    code,
    label,
    concept,
    group: code.split("_")[0],
  })),
];

/**
 * Rank catalog entries against a query. Every query term must appear in the
 * code/label/concept for a hit; exact code and label-prefix matches rank
 * first. Shared by bundled and live-catalog search.
 */
export function searchCatalog(entries, query, limit = 20) {
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  const upperQuery = String(query).trim().toUpperCase();
  const scored = [];
  for (const entry of entries) {
    const haystack = `${entry.code} ${entry.label} ${entry.concept ?? ""}`.toLowerCase();
    if (!terms.every((term) => haystack.includes(term))) continue;
    let score = 0;
    if (entry.code.toUpperCase() === upperQuery) score += 100;
    if (entry.code.toUpperCase().startsWith(upperQuery)) score += 40;
    if (entry.label.toLowerCase().startsWith(terms.join(" "))) score += 20;
    if (entry.preset_key) score += 5;
    scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.entry.code.localeCompare(b.entry.code));
  return {
    total_matches: scored.length,
    results: scored.slice(0, limit).map(({ entry }) => entry),
  };
}
