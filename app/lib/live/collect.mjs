// One collection cycle for the live coalition feed. Runs every 20 minutes on a
// Vercel Schedule, and locally via scripts/live-run.mjs. Each cycle:
//   1. pulls the news RSS feeds and keeps coalition-relevant items
//   2. harvests any Bright Data X snapshots that finished since the last run
//   3. triggers a fresh X snapshot for all participants
//   4. merges everything into the blob-stored feed
// Idempotent: items are deduped by id, snapshot ids live in blob state, and a
// run with a pending snapshot does not re-trigger.
import {
  isRelevant,
  mergeFeed,
  newsToFeedItems,
  normalizeXPosts,
  parseRssItems,
} from "./core.mjs";
import { readFeed, readState, writeFeed, writeState } from "./store.mjs";

const BD_API = "https://api.brightdata.com/datasets/v3";
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
// A snapshot normally finishes in 2-8 minutes. One that is still not ready
// after 90 minutes is written off so the pipeline cannot wedge itself.
const SNAPSHOT_ABANDON_MS = 90 * 60 * 1000;
// Do not trigger X snapshots more often than this, whatever the cron does.
const TRIGGER_COOLDOWN_MS = 15 * 60 * 1000;

async function fetchWithTimeout(url, options = {}, ms = 20000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
}

async function collectNews(config, errors) {
  const items = [];
  for (const source of config.news_sources) {
    try {
      const res = await fetchWithTimeout(source.url, { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const parsed = parseRssItems(await res.text());
      const relevant = parsed.filter((r) =>
        isRelevant(`${r.title} ${r.description}`, config.keywords),
      );
      items.push(...newsToFeedItems(relevant, source));
    } catch (err) {
      errors.push(`news:${source.id}: ${err.message}`);
    }
  }
  return items;
}

async function bd(apiKey, path, options = {}) {
  const res = await fetchWithTimeout(`${BD_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  }, 60000);
  if (!res.ok) throw new Error(`Bright Data ${path}: HTTP ${res.status}`);
  return res;
}

async function harvestSnapshots(apiKey, state, participants, errors) {
  const items = [];
  const stillPending = [];
  for (const snap of state.pendingSnapshots) {
    try {
      const progress = await (await bd(apiKey, `/progress/${snap.id}`)).json();
      if (progress.status === "ready") {
        const res = await bd(apiKey, `/snapshot/${snap.id}?format=json`);
        const records = await res.json();
        items.push(...normalizeXPosts(Array.isArray(records) ? records : [], participants));
      } else if (progress.status === "failed") {
        errors.push(`snapshot:${snap.id}: failed`);
      } else if (Date.now() - new Date(snap.at).getTime() > SNAPSHOT_ABANDON_MS) {
        errors.push(`snapshot:${snap.id}: abandoned after 90m (${progress.status})`);
      } else {
        stillPending.push(snap);
      }
    } catch (err) {
      errors.push(`snapshot:${snap.id}: ${err.message}`);
      stillPending.push(snap);
    }
  }
  state.pendingSnapshots = stillPending;
  return items;
}

async function triggerSnapshot(apiKey, config, participants, state, errors) {
  if (state.pendingSnapshots.length > 0) return;
  if (
    state.lastTriggerAt &&
    Date.now() - new Date(state.lastTriggerAt).getTime() < TRIGGER_COOLDOWN_MS
  ) {
    return;
  }
  const since = new Date(Date.now() - config.lookback_days * 86400000)
    .toISOString()
    .slice(0, 10);
  const inputs = participants.map((p) => ({
    url: `https://x.com/${p.handle}`,
    start_date: since,
    end_date: "",
  }));
  try {
    const res = await bd(
      apiKey,
      `/trigger?dataset_id=${config.x_dataset_id}&type=discover_new&discover_by=profile_url`,
      { method: "POST", body: JSON.stringify(inputs) },
    );
    const { snapshot_id } = await res.json();
    if (snapshot_id) {
      state.pendingSnapshots.push({ id: snapshot_id, at: new Date().toISOString() });
      state.lastTriggerAt = new Date().toISOString();
    }
  } catch (err) {
    errors.push(`trigger: ${err.message}`);
  }
}

/**
 * Run one collection cycle.
 * @param {object} opts
 * @param {object} opts.config data/elections/live_config.json
 * @param {Array}  opts.participants data/elections/live_participants.json
 * @param {string} [opts.apiKey] Bright Data API key
 */
export async function runCollect({ config, participants, apiKey }) {
  const state = await readState();
  if (state.stopped || !config.active) {
    return { skipped: true, reason: state.stopped ? "stopped" : "inactive" };
  }

  const errors = [];
  const newsItems = await collectNews(config, errors);
  const xItems = apiKey
    ? await harvestSnapshots(apiKey, state, participants, errors)
    : [];
  if (apiKey) {
    await triggerSnapshot(apiKey, config, participants, state, errors);
  } else {
    errors.push("trigger: missing BRIGHTDATA_API_KEY");
  }

  const existing = await readFeed();
  const before = existing.items.length;
  const items = mergeFeed(existing.items, [...newsItems, ...xItems], config.cap);
  const feed = { updatedAt: new Date().toISOString(), items, digest: existing.digest };
  await writeFeed(feed);

  state.runs = [
    {
      at: feed.updatedAt,
      news: newsItems.length,
      posts: xItems.length,
      added: items.length - before,
      feedSize: items.length,
      pending: state.pendingSnapshots.length,
      errors,
    },
    ...(state.runs ?? []),
  ].slice(0, 72);
  await writeState(state);

  return { skipped: false, news: newsItems.length, posts: xItems.length, feedSize: items.length, errors };
}
