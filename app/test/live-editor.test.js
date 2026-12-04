// Tests for the editorial layer: edits survive merges, junk is dropped,
// ranking follows public interest with freshness decay and a speaker cap,
// and duplicate coverage collapses into one item with alternate sources.
const test = require("node:test");
const assert = require("node:assert");

const corePromise = import("../lib/live/core.mjs");

const NOW = new Date("2026-12-04T10:00:00Z").getTime();
const h = (hoursAgo) => new Date(NOW - hoursAgo * 3600000).toISOString();

const item = (id, over = {}) => ({
  id,
  kind: "news",
  source: "ynet",
  sourceName: "ynet",
  title: "t" + id,
  text: "",
  url: "https://example.com/" + id,
  date: h(1),
  ...over,
});

const edited = (id, interest, over = {}, editOver = {}) =>
  item(id, {
    edit: { keep: true, facts: "עובדות " + id, interest, topic: "t-" + id, at: h(0), ...editOver },
    ...over,
  });

test("mergeFeed: a raw re-scrape does not wipe an existing edit", async () => {
  const { mergeFeed } = await corePromise;
  const existing = [edited("a", 80)];
  const incoming = [item("a", { likes: 99 })]; // fresh scrape, no edit
  const out = mergeFeed(existing, incoming, 10);
  assert.strictEqual(out[0].likes, 99, "fresh fields win");
  assert.ok(out[0].edit, "edit preserved");
  assert.strictEqual(out[0].edit.interest, 80);
});

test("pendingEdits: returns only unedited items, capped", async () => {
  const { pendingEdits } = await corePromise;
  const items = [edited("a", 50), item("b"), item("c"), item("d")];
  assert.deepStrictEqual(pendingEdits(items, 2).map((i) => i.id), ["b", "c"]);
});

test("applyEdits: merges by id, ignores unknown ids", async () => {
  const { applyEdits } = await corePromise;
  const items = [item("a"), item("b")];
  const out = applyEdits(items, [
    { id: "a", keep: false, facts: "", interest: 0, topic: "junk" },
    { id: "zz", keep: true, facts: "x", interest: 9, topic: "x" },
  ]);
  assert.strictEqual(out.find((i) => i.id === "a").edit.keep, false);
  assert.ok(!out.find((i) => i.id === "b").edit);
  assert.strictEqual(out.length, 2);
});

test("rankFeed: keeps only edited keep-items, orders by interest with decay", async () => {
  const { rankFeed } = await corePromise;
  const items = [
    edited("low-fresh", 30, { date: h(1) }),
    edited("high-old", 90, { date: h(40) }), // decayed hard
    edited("high-fresh", 85, { date: h(2) }),
    edited("junk", 95, {}, { keep: false }),
    item("unedited"),
  ];
  const out = rankFeed(items, NOW);
  assert.deepStrictEqual(
    out.map((i) => i.id).slice(0, 2),
    ["high-fresh", "low-fresh"],
    "freshness decay beats raw interest",
  );
  assert.ok(!out.find((i) => i.id === "junk"), "keep=false dropped");
  assert.ok(!out.find((i) => i.id === "unedited"), "unedited not ranked");
});

test("rankFeed: a speaker's third-plus items are demoted", async () => {
  const { rankFeed } = await corePromise;
  const items = [];
  for (let i = 0; i < 5; i++) {
    items.push(
      edited("lapid-" + i, 80 - i, { kind: "post", handle: "yairlapid", date: h(1) }),
    );
  }
  items.push(edited("other", 50, { kind: "post", handle: "ayodeh", date: h(1) }));
  const out = rankFeed(items, NOW);
  const topThree = out.slice(0, 3).map((i) => i.handle);
  assert.strictEqual(topThree.filter((x) => x === "yairlapid").length, 2, "cap of two per speaker up top");
  assert.ok(topThree.includes("ayodeh"), "the quieter voice surfaces");
});

test("groupTopics: same story across outlets collapses with alternate sources kept", async () => {
  const { groupTopics } = await corePromise;
  const items = [
    edited("y", 70, { source: "ynet", sourceName: "ynet" }, { topic: "utj-rabbis" }),
    edited("s", 55, { source: "srugim", sourceName: "סרוגים", date: h(3) }, { topic: "utj-rabbis" }),
    edited("h", 40, { source: "haaretz", sourceName: "הארץ", date: h(2) }, { topic: "utj-rabbis" }),
    edited("solo", 60, {}, { topic: "other-story" }),
  ];
  const out = groupTopics(items);
  assert.strictEqual(out.length, 2);
  const primary = out.find((i) => i.edit.topic === "utj-rabbis");
  assert.strictEqual(primary.id, "y", "highest interest leads");
  assert.strictEqual(primary.rankDate, h(1), "cluster ranks by its freshest member");
  assert.strictEqual(primary.also.length, 2);
  assert.ok(primary.also.every((a) => a.url && a.label));
});

test("israelDayKey: converts UTC instants to the Israel calendar day", async () => {
  const { israelDayKey } = await corePromise;
  assert.strictEqual(israelDayKey("2026-12-03T22:30:00Z"), "2026-12-04", "after midnight IL");
  assert.strictEqual(israelDayKey("2026-12-03T21:30:00Z"), "2026-12-03", "before midnight IL");
});

test("groupTopics: also-chips are unique per outlet", async () => {
  const { groupTopics } = await corePromise;
  const items = [
    edited("a", 70, { source: "srugim", sourceName: "סרוגים" }, { topic: "x" }),
    edited("b", 60, { source: "srugim", sourceName: "סרוגים", date: h(2) }, { topic: "x" }),
    edited("c", 50, { source: "ynet", sourceName: "ynet", date: h(3) }, { topic: "x" }),
    edited("d", 40, { source: "ynet", sourceName: "ynet", date: h(4) }, { topic: "x" }),
  ];
  const out = groupTopics(items);
  assert.strictEqual(out.length, 1);
  assert.deepStrictEqual(out[0].also.map((a) => a.label), ["ynet"], "primary outlet and dupes excluded");
});

test("groupTopics: far-apart items with the same topic stay separate", async () => {
  const { groupTopics } = await corePromise;
  const items = [
    edited("new", 70, { date: h(1) }, { topic: "same" }),
    edited("old", 70, { date: h(80) }, { topic: "same" }),
  ];
  assert.strictEqual(groupTopics(items).length, 2);
});
