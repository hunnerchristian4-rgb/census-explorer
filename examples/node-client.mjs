/**
 * Minimal programmatic MCP client: spawns the server over stdio, runs the
 * initialize handshake, lists tools, and makes one call.
 *
 * Usage:
 *   node examples/node-client.mjs
 *
 * The example call profiles Pittsburgh, PA. No API key is required; set
 * CENSUS_API_KEY before running for higher Census API rate limits.
 */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import path from "node:path";

const serverPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "bin",
  "census-explorer.js",
);

const server = spawn(process.execPath, [serverPath], {
  stdio: ["pipe", "pipe", "inherit"],
  env: process.env,
});

let nextId = 1;
const pending = new Map();
createInterface({ input: server.stdout }).on("line", (line) => {
  const message = JSON.parse(line);
  pending.get(message.id)?.(message);
  pending.delete(message.id);
});

function request(method, params) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

function notify(method) {
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method })}\n`);
}

const init = await request("initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "node-client-example", version: "0.1.0" },
});
console.log("Server:", init.result.serverInfo, "protocol:", init.result.protocolVersion);
notify("notifications/initialized");

const { result: { tools } } = await request("tools/list");
console.log("Tools:", tools.map((t) => t.name).join(", "));

const call = await request("tools/call", {
  name: "acs_profile",
  arguments: { geography: "Pittsburgh, PA", categories: ["population", "income", "poverty"] },
});
console.log(call.result.content[0].text);

server.stdin.end();
server.kill();
