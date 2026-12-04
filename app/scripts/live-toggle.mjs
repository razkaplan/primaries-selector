// Stop or resume the live feed collector without a redeploy, once the
// government is sworn in (or for maintenance):
//   node scripts/live-toggle.mjs stop
//   node scripts/live-toggle.mjs start
//   node scripts/live-toggle.mjs status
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

const { readState, writeState } = await import("../lib/live/store.mjs");
const cmd = process.argv[2];
const state = await readState();

if (cmd === "stop" || cmd === "start") {
  state.stopped = cmd === "stop";
  await writeState(state);
  console.log(cmd === "stop" ? "collector stopped" : "collector running");
} else {
  console.log(
    JSON.stringify(
      { stopped: state.stopped, pendingSnapshots: state.pendingSnapshots, lastRuns: state.runs?.slice(0, 5) },
      null,
      2,
    ),
  );
}
