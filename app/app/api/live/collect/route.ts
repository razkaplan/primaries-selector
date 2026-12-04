import { runCollect } from "@/lib/live/collect.mjs";
import config from "@/data/elections/live_config.json";
import participants from "@/data/elections/live_participants.json";

export const maxDuration = 300;

// Invoked by the Vercel Schedule (live-collect, every 20 minutes) and manually
// with the same bearer secret. Public path, so the secret check is mandatory.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const result = await runCollect({
    config,
    participants,
    apiKey: process.env.BRIGHTDATA_API_KEY,
  });
  return Response.json(result);
}
