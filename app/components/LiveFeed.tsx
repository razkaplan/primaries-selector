"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export interface LiveItem {
  id: string;
  kind: "post" | "news";
  source: string;
  sourceName?: string;
  author?: string;
  handle?: string;
  party?: string | null;
  role?: string | null;
  avatar?: string | null;
  title?: string;
  text: string;
  url: string;
  date: string;
  likes?: number | null;
  reposts?: number | null;
  views?: number | null;
  isRepost?: boolean;
}

export interface LiveFeedData {
  updatedAt: string | null;
  items: LiveItem[];
}

const FILTERS = [
  { id: "all", label: "הכול" },
  { id: "post", label: "ציוצים" },
  { id: "news", label: "חדשות" },
] as const;

const SOURCE_BADGE: Record<string, string> = {
  ynet: "bg-coral/10 text-coral-deep",
  "ynet-flash": "bg-coral/10 text-coral-deep",
  n12: "bg-brand-wash text-brand-deep",
  haaretz: "bg-ink/10 text-ink",
  srugim: "bg-mint/10 text-mint",
};

function relativeHe(iso: string, now: number): string {
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "ממש עכשיו";
  if (mins < 60) return `לפני ${mins === 1 ? "דקה" : `${mins} דקות`}`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `לפני ${hours === 1 ? "שעה" : `${hours} שעות`}`;
  const days = Math.round(hours / 24);
  return `לפני ${days === 1 ? "יום" : `${days} ימים`}`;
}

function fmtNum(n?: number | null): string | null {
  if (n == null || n === 0) return null;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`;
  return String(n);
}

export default function LiveFeed({ initial }: { initial: LiveFeedData }) {
  const [feed, setFeed] = useState<LiveFeedData>(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [now, setNow] = useState<number | null>(null);
  const [shown, setShown] = useState(40);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/live/feed", { cache: "no-store" });
      if (res.ok) setFeed(await res.json());
    } catch {
      // keep showing what we have
    }
  }, []);

  useEffect(() => {
    setNow(Date.now());
    const clock = setInterval(() => setNow(Date.now()), 60000);
    const poll = setInterval(refresh, 120000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [refresh]);

  const items = useMemo(
    () => feed.items.filter((it) => filter === "all" || it.kind === filter),
    [feed.items, filter],
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => {
              setFilter(f.id);
              setShown(40);
            }}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition-all ${
              filter === f.id
                ? "bg-ink text-sun shadow-sm"
                : "bg-card text-ink-soft hover:bg-brand-wash hover:text-brand-deep"
            }`}
          >
            {f.label}
          </button>
        ))}
        {feed.updatedAt && now && (
          <span className="mr-auto text-xs text-ink-faint">
            עודכן {relativeHe(feed.updatedAt, now)}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center text-ink-soft">
          עוד אין פריטים בפיד. האיסוף רץ כל 20 דקות, הפריטים הראשונים בדרך.
        </div>
      ) : (
        <ol className="space-y-3">
          {items.slice(0, shown).map((it) => (
            <li
              key={it.id}
              className="rounded-2xl border border-line bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
            >
              {it.kind === "post" ? (
                <div className="flex gap-3">
                  {it.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={it.avatar}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded-full border border-line"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-11 w-11 shrink-0 rounded-full bg-brand-wash" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-bold text-ink">{it.author}</span>
                      {it.party && (
                        <span className="rounded-full bg-brand-wash px-2 py-0.5 text-[11px] font-bold text-brand-deep">
                          {it.party}
                        </span>
                      )}
                      {it.isRepost && (
                        <span className="text-[11px] text-ink-faint">ריפוסט</span>
                      )}
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mr-auto text-xs text-ink-faint hover:text-brand"
                        suppressHydrationWarning
                      >
                        {now ? relativeHe(it.date, now) : it.date.slice(11, 16)} ↗
                      </a>
                    </div>
                    <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink" dir="auto">
                      {it.text}
                    </p>
                    <div className="mt-2 flex gap-4 text-xs text-ink-faint">
                      {fmtNum(it.views) && <span>{fmtNum(it.views)} צפיות</span>}
                      {fmtNum(it.likes) && <span>{fmtNum(it.likes)} לייקים</span>}
                      {fmtNum(it.reposts) && <span>{fmtNum(it.reposts)} ריפוסטים</span>}
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        SOURCE_BADGE[it.source] ?? "bg-brand-wash text-brand-deep"
                      }`}
                    >
                      {it.sourceName ?? it.source}
                    </span>
                    <span className="mr-auto text-xs text-ink-faint" suppressHydrationWarning>
                      {now ? relativeHe(it.date, now) : it.date.slice(11, 16)}
                    </span>
                  </div>
                  <a
                    href={it.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block font-bold leading-snug text-ink hover:text-brand-deep"
                  >
                    {it.title}
                  </a>
                  {it.text && (
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft">{it.text}</p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {items.length > shown && (
        <div className="mt-4 text-center">
          <button
            onClick={() => setShown((s) => s + 40)}
            className="rounded-full bg-card px-5 py-2 text-sm font-bold text-ink-soft shadow-sm hover:bg-brand-wash hover:text-brand-deep"
          >
            עוד פריטים
          </button>
        </div>
      )}
    </div>
  );
}
