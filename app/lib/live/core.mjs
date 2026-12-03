// Pure logic for the live coalition feed: RSS parsing, X post normalization,
// feed merging and RSS generation. No network, no environment: everything here
// is unit-tested in test/live-core.test.js.

/** djb2 hash as unsigned hex, for stable ids from URLs. */
export function djb2(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h.toString(16);
}

function decodeEntities(s) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function tagContent(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  if (!m) return "";
  let v = m[1].trim();
  const cdata = v.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdata) v = cdata[1].trim();
  return decodeEntities(v).trim();
}

/** Minimal RSS 2.0 item extractor. Good enough for the news feeds we read;
 * anything unparsable is dropped, never thrown. */
export function parseRssItems(xml) {
  const items = [];
  const blocks = String(xml).match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = tagContent(block, "title");
    const link = tagContent(block, "link");
    if (!title || !link) continue;
    items.push({
      title,
      link,
      pubDate: tagContent(block, "pubDate"),
      description: stripHtml(tagContent(block, "description")),
    });
  }
  return items;
}

function stripHtml(s) {
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

/** Substring keyword match, for Hebrew relevance filtering. */
export function isRelevant(text, keywords) {
  const t = String(text ?? "");
  return keywords.some((k) => t.includes(k));
}

function toIso(dateish) {
  const d = new Date(dateish ?? NaN);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** News RSS items to feed items. `source` is {id, name}. */
export function newsToFeedItems(rssItems, source) {
  const out = [];
  for (const r of rssItems) {
    const date = toIso(r.pubDate);
    if (!date) continue;
    out.push({
      id: `news-${source.id}-${djb2(r.link)}`,
      kind: "news",
      source: source.id,
      sourceName: source.name,
      title: r.title,
      text: r.description || "",
      url: r.link,
      date,
    });
  }
  return out;
}

/** Bright Data X posts records to feed items, joined with participant data. */
export function normalizeXPosts(records, participants) {
  const byHandle = new Map(
    (participants ?? []).map((p) => [p.handle.toLowerCase(), p]),
  );
  const out = [];
  for (const r of records ?? []) {
    if (!r || !r.id || !r.url) continue;
    const date = toIso(r.date_posted);
    if (!date) continue;
    const handle = String(r.user_posted ?? "").toLowerCase();
    const p = byHandle.get(handle);
    out.push({
      id: `x-${r.id}`,
      kind: "post",
      source: "x",
      handle: r.user_posted ?? "",
      author: p?.name_he ?? r.name ?? r.user_posted ?? "",
      party: p?.party_he ?? null,
      role: p?.role_he ?? null,
      avatar: p?.avatar ?? r.profile_image_link ?? null,
      text: String(r.description ?? ""),
      url: r.url,
      date,
      likes: r.likes ?? null,
      reposts: r.reposts ?? null,
      views: r.views ?? null,
      isRepost: Boolean(r.is_repost),
    });
  }
  return out;
}

/** Merge incoming into existing: dedupe by id (incoming wins), newest first, cap. */
export function mergeFeed(existing, incoming, cap = 800) {
  const byId = new Map();
  for (const it of existing ?? []) byId.set(it.id, it);
  for (const it of incoming ?? []) byId.set(it.id, it);
  return [...byId.values()]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, cap);
}

export function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rfc822(iso) {
  return new Date(iso).toUTCString().replace("GMT", "GMT");
}

/** RSS item title: for posts, author + trimmed text; for news, source + title. */
export function feedTitleForRss(item) {
  if (item.kind === "news") {
    return `${item.sourceName ?? item.source}: ${item.title}`;
  }
  const text = String(item.text ?? "").replace(/\s+/g, " ").trim();
  const prefix = `${item.author}: `;
  const room = 120 - prefix.length;
  const body = text.length > room ? `${text.slice(0, room - 1)}…` : text;
  return prefix + body;
}

/** Build an RSS 2.0 document for the feed. */
export function buildRss({ site, title, description, items }) {
  const feedUrl = `${site}/live/rss.xml`;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    `<title>${escapeXml(title)}</title>`,
    `<link>${escapeXml(`${site}/live`)}</link>`,
    `<atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>`,
    `<description>${escapeXml(description)}</description>`,
    "<language>he</language>",
    `<lastBuildDate>${rfc822(items[0]?.date ?? new Date().toISOString())}</lastBuildDate>`,
    "<ttl>20</ttl>",
  ];
  for (const item of items) {
    lines.push(
      "<item>",
      `<title>${escapeXml(feedTitleForRss(item))}</title>`,
      `<link>${escapeXml(item.url)}</link>`,
      `<guid isPermaLink="false">${escapeXml(item.id)}</guid>`,
      `<pubDate>${rfc822(item.date)}</pubDate>`,
      `<description>${escapeXml(item.text ?? item.title ?? "")}</description>`,
      "</item>",
    );
  }
  lines.push("</channel>", "</rss>");
  return lines.join("\n");
}
