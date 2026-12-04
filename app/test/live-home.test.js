// Structural guards for the live feed as the home page.
const test = require("node:test");
const assert = require("node:assert");
const { readFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");

const APP = join(__dirname, "..");

test("home page is the live feed, with the feed before the timeline", () => {
  const src = readFileSync(join(APP, "app", "page.tsx"), "utf8");
  assert.ok(src.includes("LiveFeed"), "home must render the live feed");
  assert.ok(src.includes('canonical: "/"'), "home canonical stays /");
  const feedAt = src.indexOf("<LiveFeed");
  const timelineAt = src.indexOf("ציר הדרמה");
  assert.ok(feedAt > -1 && timelineAt > -1, "feed and timeline both present");
  assert.ok(feedAt < timelineAt, "feed renders above the timeline");
});

test("the old overview survives at /overview", () => {
  assert.ok(existsSync(join(APP, "app", "overview", "page.tsx")));
  const src = readFileSync(join(APP, "app", "overview", "page.tsx"), "utf8");
  assert.ok(src.includes('canonical: "/overview"'));
});

test("/live redirects home but /live/rss.xml stays a route", () => {
  const cfg = readFileSync(join(APP, "next.config.ts"), "utf8");
  assert.ok(/source:\s*"\/live"/.test(cfg), "redirect for /live");
  assert.ok(existsSync(join(APP, "app", "live", "rss.xml", "route.ts")), "rss route kept");
  assert.ok(!existsSync(join(APP, "app", "live", "page.tsx")), "no page left at /live");
});

test("nav: home tab is the live feed, overview linked", () => {
  const nav = readFileSync(join(APP, "components", "KnessetNav.tsx"), "utf8");
  assert.ok(nav.includes('{ href: "/", label: "שידור חי" }'));
  assert.ok(nav.includes('"/overview"'));
});
