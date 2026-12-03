import { buildRss } from "@/lib/live/core.mjs";
import { readFeed } from "@/lib/live/store.mjs";

const SITE = "https://elections.gtmascode.dev";

export async function GET() {
  const feed = await readFeed();
  const xml = buildRss({
    site: SITE,
    title: "בחירות2026 | הרכבת הממשלה בשידור חי",
    description:
      "ציוצים של כל השחקנים במשא ומתן הקואליציוני וכותרות מ-ynet, הארץ, N12 וסרוגים, מתעדכן כל 20 דקות עד שתושבע ממשלה.",
    items: feed.items.slice(0, 100),
  });
  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
