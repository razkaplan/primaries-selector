import { buildRss } from "@/lib/live/core.mjs";
import { readFeed } from "@/lib/live/store.mjs";

const SITE = "https://elections.gtmascode.dev";

export async function GET() {
  const feed = await readFeed();
  // Edited items only: dry attributed facts instead of raw headlines and spin.
  const edited = feed.items
    .filter((it: { edit?: { keep: boolean } }) => it.edit?.keep)
    .map((it: { edit?: { facts: string }; kind: string; sourceName?: string }) => ({
      ...it,
      // The facts line is already attributed, so no author prefix is needed.
      kind: "news",
      sourceName: it.kind === "post" ? "ציוץ" : it.sourceName,
      title: it.edit!.facts,
      text: it.edit!.facts,
    }));
  const items = (edited.length > 0 ? edited : feed.items).slice(0, 100);
  const xml = buildRss({
    site: SITE,
    title: "בחירות2026 | הרכבת הממשלה בשידור חי",
    description:
      "המשא ומתן הקואליציוני בעובדות יבשות: ציוצים של כל השחקנים וכותרות מ-ynet, הארץ, N12 וסרוגים אחרי עריכת תוכן ניטרלית, מתעדכן כל 20 דקות עד שתושבע ממשלה.",
    items,
  });
  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
