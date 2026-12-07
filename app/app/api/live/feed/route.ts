import { readFeed } from "@/lib/live/store.mjs";

// The browser feed poller and the /live page both read from here, so the
// blob read is shared and CDN-cached for a minute.
export async function GET() {
  try {
    const feed = await readFeed();
    return Response.json(feed, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch {
    // Transient storage failure: tell pollers to keep what they have.
    return new Response(null, { status: 503, headers: { "Retry-After": "120" } });
  }
}
