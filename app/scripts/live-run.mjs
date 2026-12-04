// Run one live-feed collection cycle locally (same code the Vercel Schedule
// runs). Needs BRIGHTDATA_API_KEY and BLOB_READ_WRITE_TOKEN in app/.env.local.
//   node scripts/live-run.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
try {
  for (const line of readFileSync(join(appDir, ".env.local"), "utf8").split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {
  // no .env.local: rely on the environment
}

const { runCollect } = await import("../lib/live/collect.mjs");
const config = JSON.parse(readFileSync(join(appDir, "data/elections/live_config.json"), "utf8"));
const participants = JSON.parse(
  readFileSync(join(appDir, "data/elections/live_participants.json"), "utf8"),
);

const result = await runCollect({
  config,
  participants,
  apiKey: process.env.BRIGHTDATA_API_KEY,
});
console.log(JSON.stringify(result, null, 2));
