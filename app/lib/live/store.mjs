// Persistence for the live feed. Primary backend: the public repo's
// `live-data` branch via the GitHub contents API (the Vercel Blob store was
// suspended on 2026-12-06 when the account hit the free usage threshold, and
// it blocked reads too). Documents:
//   live/feed.json  - the merged feed items (+ the daily digest)
//   live/state.json - collector state: pending snapshots, run log, stop flag
// Writes are optimistic: the blob sha from the last read is sent with the PUT,
// and on a conflict the write is retried once against the fresh sha
// (last-writer-wins, like the old Blob backend; the 20-minute cycles are
// idempotent and self-heal).

const REPO = "razkaplan/primaries-selector";
const BRANCH = "live-data";
const API = `https://api.github.com/repos/${REPO}/contents`;

export const EMPTY_STATE = {
  stopped: false,
  pendingSnapshots: [],
  lastTriggerAt: null,
  runs: [],
};

const shaCache = new Map();

/** fetch with one retry for transient network failures (a kept-alive socket
 * GitHub closed while a long claude call ran, a dropped connection). */
async function ghFetch(url, opts) {
  try {
    return await fetch(url, opts);
  } catch {
    await new Promise((r) => setTimeout(r, 600));
    return fetch(url, opts);
  }
}

function headers(extra = {}) {
  const token = process.env.GITHUB_DATA_TOKEN;
  return {
    "User-Agent": "elections-live-feed",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

function rememberSha(path, res) {
  const etag = res.headers.get("etag");
  const sha = etag?.replace(/^W\//, "").replaceAll('"', "");
  if (sha) shaCache.set(path, sha);
  return sha;
}

async function readJson(path, fallback) {
  const res = await ghFetch(`${API}/${path}?ref=${BRANCH}`, {
    headers: headers({ Accept: "application/vnd.github.raw+json" }),
    cache: "no-store",
  });
  // Only a true "file does not exist yet" falls back to the empty default.
  // Any other failure throws, so a writer never rebuilds on top of nothing
  // and wipes the data (which happened once on 2026-12-07 with a transient
  // read error between a collect and an edit cycle).
  if (res.status === 404) return fallback;
  if (!res.ok) throw new Error(`github read ${path}: HTTP ${res.status}`);
  rememberSha(path, res);
  return await res.json();
}

async function freshSha(path) {
  const res = await ghFetch(`${API}/${path}?ref=${BRANCH}`, {
    method: "HEAD",
    headers: headers({ Accept: "application/vnd.github.raw+json" }),
    cache: "no-store",
  });
  if (res.status === 404) return undefined;
  return res.ok ? rememberSha(path, res) : undefined;
}

async function putOnce(path, body, sha) {
  return ghFetch(`${API}/${path}`, {
    method: "PUT",
    headers: headers({ Accept: "application/vnd.github+json" }),
    body: JSON.stringify({
      message: `data: ${path} ${new Date().toISOString()}`,
      content: Buffer.from(body).toString("base64"),
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });
}

async function writeJson(path, value) {
  const body = JSON.stringify(value);
  let sha = shaCache.get(path) ?? (await freshSha(path));
  let res = await putOnce(path, body, sha);
  if (res.status === 409 || res.status === 422) {
    sha = await freshSha(path);
    res = await putOnce(path, body, sha);
  }
  if (!res.ok) {
    throw new Error(`github write ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  const out = await res.json();
  if (out?.content?.sha) shaCache.set(path, out.content.sha);
}

export const readFeed = () => readJson("live/feed.json", { updatedAt: null, items: [] });
export const writeFeed = (feed) => writeJson("live/feed.json", feed);
export const readState = () => readJson("live/state.json", EMPTY_STATE);
export const writeState = (state) => writeJson("live/state.json", state);
