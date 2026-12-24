# Sample prompts

Copy-paste these into Claude (or any MCP client) with census-explorer connected.
No API key needed for any of them.

## Profiles (`acs_profile`)

- “Profile Pittsburgh, PA — population, income, poverty, age, race, and housing.”
- “What's the median household income and poverty rate in Allegheny County, Pennsylvania? Include margins of error.”
- “Profile ZIP code 15213 and summarize how it looks demographically.”
- “Give me the ACS 5-year profile for Chester County, South Carolina, and compare its poverty rate with the state of South Carolina.”

## Comparisons (`acs_compare`)

- “Compare Pittsburgh, PA and Philadelphia, PA. Where do they differ most in percentage terms?”
- “Compare Allegheny County, PA with Cook County, IL on income, housing costs, and vacancy.”
- “How does tract 42003020100 compare with Allegheny County overall?”
- “Compare Pennsylvania and Ohio on median age, home values, and rent — is each difference bigger than the margin of error?”

## Geography lookup (`geography_lookup`)

- “What's the FIPS code for Chester County, South Carolina?”
- “Look up every place in Pennsylvania matching ‘Beaver’.”
- “What county is GEOID 42003?”

## Variable search (`acs_variables_search`)

- “Find the ACS variable for median gross rent.”
- “Search the live ACS catalog for variables about bachelor's degrees.”
- “What variables start with B25064?”

## Follow-ups that work well

- “Turn that comparison into a Markdown table for my paper, with the ACS vintage and variable codes in a footnote.”
- “Which of those differences are actually meaningful given the margins of error?”
- “Redo that with the 2022 ACS 5-year data — what changed?”
