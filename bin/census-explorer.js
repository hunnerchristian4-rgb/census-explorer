#!/usr/bin/env node
import { startServer, SERVER_INFO } from "../src/server.js";

const arg = process.argv[2];
if (arg === "--help" || arg === "-h") {
  console.log(`census-explorer ${SERVER_INFO.version} — ACS tools library + MCP server (stdio).

Usage:
  npx -y census-explorer           Start the MCP server (speaks JSON-RPC on stdio;
                                   connect it from Claude Desktop/Code or any MCP client)
  census-explorer --help           This message
  census-explorer --version        Print version

Tools: acs_profile, acs_compare, acs_variables_search, geography_lookup.
No API key required. Set CENSUS_API_KEY (free) for higher Census API rate
limits. See README.md.`);
} else if (arg === "--version" || arg === "-v") {
  console.log(SERVER_INFO.version);
} else {
  startServer();
}
