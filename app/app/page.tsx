import type { Metadata } from "next";
import Link from "next/link";
import KnessetNav from "@/components/KnessetNav";
import KnessetFooter from "@/components/KnessetFooter";
import ShareBar from "@/components/ShareBar";
import LiveFeed, { type LiveFeedData } from "@/components/LiveFeed";
import { israelDayKey } from "@/lib/live/core.mjs";
import { readFeed } from "@/lib/live/store.mjs";
import timelineData from "@/data/elections/live_timeline.json";
import participants from "@/data/elections/live_participants.json";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "הרכבת הממשלה בשידור חי | בחירות2026",
  description:
    "פיד חי של המשא ומתן הקואליציוני אחרי בחירות 2026: ציוצים של איזנקוט, נתניהו, בנט, לפיד וכל השחקנים, וכותרות מ-ynet, הארץ, N12 וסרוגים. מתעדכן כל 20 דקות, עם RSS.",
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": "/live/rss.xml" },
  },
};

const TAG_STYLE: Record<string, string> = {
  דרמה: "bg-coral/10 text-coral-deep",
  משבר: "bg-coral/10 text-coral-deep",
  תוצאות: "bg-brand-wash text-brand-deep",
  הצפוי: "bg-sun/20 text-ink",
};

const MORE = [
  { href: "/overview", emoji: "🧭", title: "הסקירה המלאה", blurb: "סקרים, רשימות, קואליציות ומי מממן" },
  { href: "/knesset/results", emoji: "🗳️", title: "תוצאות הבחירות", blurb: "התוצאות הסופיות מול המדגמים" },
  { href: "/knesset/polls/more", emoji: "🧩", title: "חשבון הקואליציות", blurb: "מי יכול להרכיב ממשלה, לפי ההצהרות" },
  { href: "/knesset/markets", emoji: "💸", title: "שוקי חיזוי", blurb: "מי יהיה רה״מ לפי המהמרים בכסף אמיתי" },
];

const ELECTION_MS = new Date("2026-10-27T00:00:00+02:00").getTime();
const DEADLINE_MS = new Date("2026-12-06T23:59:00+02:00").getTime();

function daysSinceElection(now: number): number {
  return Math.floor((now - ELECTION_MS) / 86400000);
}

/** The mandate-deadline chip, phrased for today. */
function deadlineHe(now: number): string {
  const d = Math.ceil((DEADLINE_MS - now) / 86400000);
  if (d < 0) return "המנדט פג. ארכה אפשרית עד 20.12";
  if (d === 0) return "תום המנדט היום. ארכה אפשרית עד 20.12";
  if (d === 1) return "תום המנדט מחר. ארכה אפשרית עד 20.12";
  if (d === 2) return "תום המנדט בעוד יומיים. ארכה אפשרית עד 20.12";
  return `תום המנדט בעוד ${d} ימים. ארכה אפשרית עד 20.12`;
}

function fmtHe(dateIso: string, approx: boolean): string {
  const d = new Date(dateIso + "T00:00:00Z");
  const s = d.toLocaleDateString("he-IL", { day: "numeric", month: "long", timeZone: "UTC" });
  return approx ? `בסביבות ${s}` : s;
}

export default async function LiveHome() {
  let feed: LiveFeedData = { updatedAt: null, items: [] };
  try {
    feed = (await readFeed()) as LiveFeedData;
  } catch {
    // blob unavailable: render the page with an empty feed
  }
  const { events } = timelineData;
  const now = Date.now();

  return (
    <main className="min-h-screen">
      <KnessetNav active="/" />

      <section className="mx-auto max-w-5xl px-4 pt-8">
        <div className="flex items-center gap-2 text-sm font-bold text-coral-deep">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-coral opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-coral" />
          </span>
          שידור חי · מתעדכן כל 20 דקות עד השבעת הממשלה
        </div>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <h1 className="font-display text-4xl leading-tight sm:text-5xl">
            מי מרכיב כאן ממשלה?
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/live/rss.xml"
              className="rounded-full bg-sun px-4 py-1.5 text-sm font-bold text-ink shadow-sm hover:bg-sun/80"
            >
              RSS להרשמה
            </a>
            <a
              href="#timeline"
              className="rounded-full bg-card px-4 py-1.5 text-sm font-bold text-ink-soft shadow-sm hover:bg-brand-wash hover:text-brand-deep"
            >
              מה קרה עד כה ⌄
            </a>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-soft">
          <span>
            <b className="font-display text-xl text-brand">48</b> מנדטים חתומים לגוש איזנקוט
          </span>
          <span>
            <b className="font-display text-xl text-coral-deep">13</b> חסרים ל-61, דרך רע"מ ויהדות התורה
          </span>
          <span>
            <b className="font-display text-xl text-ink">6.12</b> {deadlineHe(now)}
          </span>
        </div>
      </section>

      {feed.digest && feed.digest.date === israelDayKey(new Date(now).toISOString()) && (
        <section className="mx-auto mt-6 max-w-5xl px-4">
          <div className="rounded-2xl border border-brand/20 bg-brand-wash p-4">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="font-display text-xl text-brand-deep">היום עד כה</h2>
              <span className="text-xs text-ink-faint">
                עודכן {new Date(feed.digest.at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" })}
              </span>
            </div>
            <ul className="mt-2 space-y-1.5">
              {feed.digest.bullets.map((b) => (
                <li key={b} className="flex gap-2 text-[15px] leading-snug text-ink">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                  {b}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="mx-auto mt-6 max-w-5xl px-4">
        <LiveFeed initial={feed} participants={participants} />
        <div className="mt-6">
          <ShareBar
            path="/"
            text="הרכבת הממשלה בשידור חי: הציוצים של כל השחקנים והכותרות, במקום אחד, מתעדכן כל 20 דקות:"
          />
        </div>
      </section>

      <section id="timeline" className="mx-auto mt-12 max-w-5xl scroll-mt-20 px-4">
        <h2 className="font-display text-2xl">ציר הדרמה, מהקלפי ועד היום</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {daysSinceElection(now)} ימים בלי ממשלה: מהתוצאות, דרך 67 הממליצים והפוטש בביחד, ועד קו הסיום של המנדט.
        </p>
        <ol className="mt-4 space-y-0 border-r-2 border-line pr-5">
          {events.map((e) => (
            <li key={e.date + e.title} className="relative pb-6 last:pb-0">
              <span className="absolute -right-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-paper bg-brand" />
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-xs font-bold text-ink-faint">{fmtHe(e.date, e.approx)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    TAG_STYLE[e.tag] ?? "bg-brand-wash text-brand-deep"
                  }`}
                >
                  {e.tag}
                </span>
              </div>
              <h3 className="mt-0.5 font-bold text-ink">{e.title}</h3>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft">{e.body}</p>
              <a
                href={e.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs font-bold text-brand hover:text-brand-deep"
              >
                מקור: {e.source_name} ↗
              </a>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mt-12 max-w-5xl px-4 pb-12">
        <h2 className="font-display text-2xl">כל הדאטה של הבחירות</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MORE.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="rounded-2xl border border-line bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
            >
              <div className="text-2xl">{c.emoji}</div>
              <div className="mt-1 font-bold text-ink">{c.title}</div>
              <div className="mt-1 text-sm leading-snug text-ink-soft">{c.blurb}</div>
            </Link>
          ))}
        </div>
      </section>

      <KnessetFooter />
    </main>
  );
}
