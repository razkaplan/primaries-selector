import type { Metadata } from "next";
import KnessetNav from "@/components/KnessetNav";
import KnessetFooter from "@/components/KnessetFooter";
import ShareBar from "@/components/ShareBar";
import LiveFeed, { type LiveFeedData } from "@/components/LiveFeed";
import { readFeed } from "@/lib/live/store.mjs";
import timelineData from "@/data/elections/live_timeline.json";
import participants from "@/data/elections/live_participants.json";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "הרכבת הממשלה בשידור חי",
  description:
    "פיד חי של המשא ומתן הקואליציוני אחרי בחירות 2026: ציוצים של איזנקוט, נתניהו, בנט, לפיד וכל השחקנים, וכותרות מ-ynet, הארץ, N12 וסרוגים. מתעדכן כל 20 דקות, עם RSS.",
  alternates: {
    canonical: "/live",
    types: { "application/rss+xml": "/live/rss.xml" },
  },
};

const TAG_STYLE: Record<string, string> = {
  דרמה: "bg-coral/10 text-coral-deep",
  משבר: "bg-coral/10 text-coral-deep",
  תוצאות: "bg-brand-wash text-brand-deep",
  הצפוי: "bg-sun/20 text-ink",
};

function fmtHe(dateIso: string, approx: boolean): string {
  const d = new Date(dateIso + "T00:00:00Z");
  const s = d.toLocaleDateString("he-IL", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return approx ? `בסביבות ${s}` : s;
}

export default async function LivePage() {
  let feed: LiveFeedData = { updatedAt: null, items: [] };
  try {
    feed = (await readFeed()) as LiveFeedData;
  } catch {
    // blob unavailable: render the page with an empty feed
  }
  const { events } = timelineData;

  return (
    <main className="min-h-screen">
      <KnessetNav active="/live" />

      <section className="mx-auto max-w-5xl px-4 pt-10">
        <div className="flex items-center gap-2 text-sm font-bold text-coral-deep">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-coral opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-coral" />
          </span>
          שידור חי · מתעדכן כל 20 דקות עד השבעת הממשלה
        </div>
        <h1 className="font-display mt-2 text-4xl leading-tight sm:text-5xl">
          מי מרכיב כאן ממשלה?
        </h1>
        <p className="mt-3 max-w-3xl text-lg leading-relaxed text-ink-soft">
          37 ימים אחרי הבחירות, לגדי איזנקוט יש 48 מנדטים חתומים, מולו גוש של 53,
          והמנדט פג ב-6 בדצמבר. בינתיים ביחד של בנט התפרקה בשידור חי. כאן רצים,
          במקום אחד: הציוצים של כל השחקנים והכותרות מ-ynet, הארץ, N12 וסרוגים.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a
            href="/live/rss.xml"
            className="rounded-full bg-sun px-4 py-1.5 text-sm font-bold text-ink shadow-sm hover:bg-sun/80"
          >
            RSS להרשמה
          </a>
          <span className="text-sm text-ink-faint">
            כל פריט עם קישור למקור. בלי פרשנות, בלי אג'נדה.
          </span>
        </div>
      </section>

      <section className="mx-auto mt-8 max-w-5xl px-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-card p-4">
            <div className="font-display text-3xl text-brand">48</div>
            <div className="mt-1 text-sm leading-snug text-ink-soft">
              מנדטי גוש השינוי שחתמו הסכמים: ישר, ביחד, הדמוקרטים וישראל ביתנו.
              אחרי הפיצול בביחד, ההסכם איתה נפתח מחדש
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-card p-4">
            <div className="font-display text-3xl text-coral-deep">13</div>
            <div className="mt-1 text-sm leading-snug text-ink-soft">
              המנדטים החסרים ל-61 עוברים דרך רע"מ (8) ויהדות התורה (7)
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-card p-4">
            <div className="font-display text-3xl text-ink">6.12</div>
            <div className="mt-1 text-sm leading-snug text-ink-soft">
              תום המנדט. ארכה נשיאותית אפשרית עד 20 בדצמבר
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-5xl px-4">
        <h2 className="font-display text-2xl">ציר הדרמה, מהקלפי ועד היום</h2>
        <ol className="mt-4 space-y-0 border-r-2 border-line pr-5">
          {events.map((e) => (
            <li key={e.date + e.title} className="relative pb-6 last:pb-0">
              <span className="absolute -right-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-paper bg-brand" />
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-xs font-bold text-ink-faint">
                  {fmtHe(e.date, e.approx)}
                </span>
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

      <section className="mx-auto mt-10 max-w-5xl px-4">
        <h2 className="font-display text-2xl">מי בפיד</h2>
        <p className="mt-1 text-sm text-ink-soft">
          כל חשבונות ה-X של השחקנים המרכזיים במשא ומתן, אומתו מול הפרופילים עצמם.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {participants.map((p) => (
            <a
              key={p.id}
              href={`https://x.com/${p.handle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-3 pr-1 text-sm hover:border-brand"
            >
              {p.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.avatar} alt="" className="h-6 w-6 rounded-full" loading="lazy" />
              ) : (
                <span className="h-6 w-6 rounded-full bg-brand-wash" />
              )}
              <span className="font-bold text-ink">{p.name_he}</span>
              {p.party_he && <span className="text-xs text-ink-faint">{p.party_he}</span>}
            </a>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-5xl px-4 pb-6">
        <h2 className="font-display text-2xl">הפיד</h2>
        <p className="mb-4 mt-1 text-sm text-ink-soft">
          ציוצים וכותרות רלוונטיות בלבד, לפי מילות מפתח של המשא ומתן. הדף מתרענן לבד.
        </p>
        <LiveFeed initial={feed} />
        <div className="mt-6">
          <ShareBar
            path="/live"
            text="הרכבת הממשלה בשידור חי: הציוצים של כל השחקנים והכותרות, במקום אחד, מתעדכן כל 20 דקות:"
          />
        </div>
      </section>

      <KnessetFooter />
    </main>
  );
}
