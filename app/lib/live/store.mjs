// Vercel Blob persistence for the live feed. Two documents:
//   live/feed.json  - the merged feed items
//   live/state.json - collector state: pending snapshots, run log, stop flag
import { head, put } from "@vercel/blob";

const FEED_PATH = "live/feed.json";
const STATE_PATH = "live/state.json";

export const EMPTY_STATE = {
  stopped: false,
  pendingSnapshots: [],
  lastTriggerAt: null,
  runs: [],
};

async function readJson(path, fallback) {
  try {
    const meta = await head(path);
    const res = await fetch(`${meta.url}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return fallback;
    return await res.json();
  } catch {
    return fallback;
  }
}

async function writeJson(path, value) {
  await put(path, JSON.stringify(value), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  });
}

export const readFeed = () => readJson(FEED_PATH, { updatedAt: null, items: [] });
export const writeFeed = (feed) => writeJson(FEED_PATH, feed);
export const readState = () => readJson(STATE_PATH, EMPTY_STATE);
export const writeState = (state) => writeJson(STATE_PATH, state);
