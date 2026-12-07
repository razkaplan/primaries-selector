// Tests for the live coalition feed core logic (lib/live/core.mjs).
// Run: node --test test/*.test.js
const test = require("node:test");
const assert = require("node:assert");

const corePromise = import("../lib/live/core.mjs");

const RSS_FIXTURE = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel>
<title>ynet - חדשות</title>
<item>
  <title><![CDATA[איזנקוט: "ממשיך בשיחות עם השותפים העתידיים"]]></title>
  <link>https://www.ynet.co.il/news/article/abc123</link>
  <pubDate>Wed, 03 Dec 2026 09:15:00 +0200</pubDate>
  <description><![CDATA[יו"ר ישר נפגש עם ששת חברי הכנסת]]></description>
</item>
<item>
  <title>מזג האוויר: גשם &amp; רוח בצפון</title>
  <link>https://www.ynet.co.il/news/article/weather1</link>
  <pubDate>Wed, 03 Dec 2026 08:00:00 +0200</pubDate>
  <description>תחזית</description>
</item>
</channel></rss>`;

const X_RECORD = {
  id: "2128029356102426981",
  url: "https://x.com/netanyahu/status/2128029356102426981",
  date_posted: "2026-12-02T07:31:50.000Z",
  description: "Today the world lost one of the most brilliant investors",
  name: "Benjamin Netanyahu - בנימין נתניהו",
  user_posted: "netanyahu",
  profile_image_link: "https://pbs.twimg.com/x_normal.jpg",
  likes: 20741,
  reposts: 1826,
  views: 1076713,
  is_repost: false,
};

const PARTICIPANTS = [
  {
    id: "netanyahu",
    handle: "netanyahu",
    name_he: "בנימין נתניהו",
    party_he: "הליכוד",
    role_he: "ראש הממשלה ויו\"ר הליכוד",
  },
];

test("parseRssItems: decodes CDATA and entities, keeps link and pubDate", async () => {
  const { parseRssItems } = await corePromise;
  const items = parseRssItems(RSS_FIXTURE);
  assert.strictEqual(items.length, 2);
  assert.strictEqual(items[0].title, 'איזנקוט: "ממשיך בשיחות עם השותפים העתידיים"');
  assert.strictEqual(items[0].link, "https://www.ynet.co.il/news/article/abc123");
  assert.ok(items[0].pubDate.includes("2026"));
  assert.strictEqual(items[1].title, "מזג האוויר: גשם & רוח בצפון");
});

test("isRelevant: matches Hebrew keywords as substrings", async () => {
  const { isRelevant } = await corePromise;
  const kw = ["איזנקוט", "קואליצי", "המנדט"];
  assert.ok(isRelevant("איזנקוט נפגש עם הנשיא", kw));
  assert.ok(isRelevant("המשא ומתן הקואליציוני נמשך", kw));
  assert.ok(!isRelevant("מזג האוויר: גשם ורוח בצפון", kw));
});

test("newsToFeedItems: stable ids per link, relevant fields set", async () => {
  const { parseRssItems, newsToFeedItems } = await corePromise;
  const src = { id: "ynet", name: "ynet" };
  const a = newsToFeedItems(parseRssItems(RSS_FIXTURE), src);
  const b = newsToFeedItems(parseRssItems(RSS_FIXTURE), src);
  assert.strictEqual(a.length, 2);
  assert.strictEqual(a[0].id, b[0].id, "same link must give same id");
  assert.strictEqual(a[0].kind, "news");
  assert.strictEqual(a[0].source, "ynet");
  assert.ok(a[0].date.startsWith("2026-12-03T"), `ISO date, got ${a[0].date}`);
  assert.strictEqual(a[0].url, "https://www.ynet.co.il/news/article/abc123");
});

test("normalizeXPosts: joins participant metadata, skips broken records", async () => {
  const { normalizeXPosts } = await corePromise;
  const items = normalizeXPosts([X_RECORD, { description: "no id" }], PARTICIPANTS);
  assert.strictEqual(items.length, 1);
  const it = items[0];
  assert.strictEqual(it.kind, "post");
  assert.strictEqual(it.source, "x");
  assert.strictEqual(it.handle, "netanyahu");
  assert.strictEqual(it.author, "בנימין נתניהו");
  assert.strictEqual(it.party, "הליכוד");
  assert.strictEqual(it.date, "2026-12-02T07:31:50.000Z");
  assert.strictEqual(it.likes, 20741);
  assert.ok(it.id.startsWith("x-"));
});

test("mergeFeed: dedupes by id, sorts newest first, caps length", async () => {
  const { mergeFeed } = await corePromise;
  const old = [
    { id: "a", date: "2026-12-01T10:00:00Z", text: "old" },
    { id: "b", date: "2026-12-02T10:00:00Z" },
  ];
  const incoming = [
    { id: "a", date: "2026-12-01T10:00:00Z", text: "updated", likes: 5 },
    { id: "c", date: "2026-12-03T10:00:00Z" },
  ];
  const merged = mergeFeed(old, incoming, 2);
  assert.strictEqual(merged.length, 2, "capped at 2");
  assert.strictEqual(merged[0].id, "c", "newest first");
  assert.strictEqual(merged[1].id, "b");
  const full = mergeFeed(old, incoming, 10);
  assert.strictEqual(full.length, 3);
  assert.strictEqual(full.find((i) => i.id === "a").text, "updated", "incoming wins on dup");
});

test("buildRss: valid channel, Hebrew language, escaped content, RFC822 dates", async () => {
  const { buildRss } = await corePromise;
  const xml = buildRss({
    site: "https://elections.gtmascode.dev",
    title: "בחירות2026 <חי>",
    description: "פיד & עדכונים",
    items: [
      {
        id: "x-1",
        kind: "post",
        author: "בנימין נתניהו",
        text: 'ציוץ עם <סוגריים> ו"מרכאות" & אמפרסנד',
        url: "https://x.com/netanyahu/status/1",
        date: "2026-12-02T07:31:50.000Z",
      },
    ],
  });
  assert.ok(xml.startsWith("<?xml"));
  assert.ok(xml.includes("<language>he</language>"));
  assert.ok(xml.includes("&lt;חי&gt;"), "title escaped");
  assert.ok(xml.includes("פיד &amp; עדכונים"), "description escaped");
  assert.ok(!/<description>[^<]*<סוגריים>/.test(xml), "item text escaped");
  assert.ok(/Wed, 02 Dec 2026 07:31:50 GMT/.test(xml), "RFC822 pubDate");
  assert.ok(xml.includes("<guid isPermaLink=\"false\">x-1</guid>"));
  assert.ok(!xml.includes("—") && !xml.includes("–"), "no em/en dashes");
});

test("feedTitleForRss: post gets author prefix, news keeps title", async () => {
  const { feedTitleForRss } = await corePromise;
  const post = feedTitleForRss({ kind: "post", author: "יאיר לפיד", text: "טקסט ארוך מאוד ".repeat(20) });
  assert.ok(post.startsWith("יאיר לפיד:"));
  assert.ok(post.length <= 120);
  const news = feedTitleForRss({ kind: "news", source: "ynet", title: "כותרת" });
  assert.strictEqual(news, "ynet: כותרת");
});
