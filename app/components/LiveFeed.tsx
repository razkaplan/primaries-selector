"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { groupTopics, rankFeed } from "@/lib/live/core.mjs";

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
  edit?: { keep: boolean; facts: string; interest: number; topic: string; at: string };
  also?: { label: string; url: string }[];
}

export interface LiveFeedData {
  updatedAt: string | null;
  items: LiveItem[];
  digest?: { date: string; at: string; bullets: string[] };
}

export interface Participant {
  id: string;
  handle: string;
  name_he: string;
  party_he: string | null;
  avatar: string | null;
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
  kikar: "bg-sun/25 text-ink",
  maariv: "bg-brand-wash text-brand-deep",
  israelhayom: "bg-ink/10 text-ink",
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

/** Day key in Israel time, for the date separators. */
function dayKey(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}

function dayLabel(key: string, todayKey: string): string {
  if (key === todayKey) return "היום";
  const d = new Date(key + "T12:00:00Z");
  const yesterday = new Date(new Date(todayKey + "T12:00:00Z").getTime() - 86400000)
    .toISOString()
    .slice(0, 10);
  if (key === yesterday) return "אתמול";
  return d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

function AlsoChips({ item }: { item: LiveItem }) {
  if (!item.also?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-ink-faint">
      <span>גם אצל:</span>
      {item.also.map((a) => (
        <a
          key={a.url}
          href={a.url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-brand-wash px-2 py-0.5 text-brand-deep hover:bg-brand hover:text-white"
        >
          {a.label} ↗
        </a>
      ))}
    </div>
  );
}

export default function LiveFeed({
  initial,
  participants,
}: {
  initial: LiveFeedData;
  participants: Participant[];
}) {
  const [feed, setFeed] = useState<LiveFeedData>(initial);
  const [pending, setPending] = useState<LiveFeedData | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [sort, setSort] = useState<"interest" | "time">("interest");
  const [who, setWho] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [shown, setShown] = useState(40);
  const knownIds = useRef<Set<string>>(new Set(initial.items.map((i) => i.id)));

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/live/feed", { cache: "no-store" });
      if (!res.ok) return;
      const next: LiveFeedData = await res.json();
      const hasNew = next.items.some((i) => !knownIds.current.has(i.id));
      if (hasNew && window.scrollY > 200) {
        setPending(next);
      } else {
        knownIds.current = new Set(next.items.map((i) => i.id));
        setPending(null);
        setFeed(next);
      }
    } catch {
      // keep showing what we have
    }
  }, []);

  const applyPending = useCallback(() => {
    if (!pending) return;
    knownIds.current = new Set(pending.items.map((i) => i.id));
    setFeed(pending);
    setPending(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pending]);

  useEffect(() => {
    setNow(Date.now());
    const clock = setInterval(() => setNow(Date.now()), 60000);
    const poll = setInterval(refresh, 120000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [refresh]);

  const selected = useMemo(
    () => participants.find((p) => p.id === who) ?? null,
    [participants, who],
  );

  const items = useMemo(() => {
    let out: LiveItem[] = feed.items;
    if (sort === "interest") {
      const ref = now ?? (feed.updatedAt ? new Date(feed.updatedAt).getTime() : 0);
      out = rankFeed(groupTopics(out), ref || undefined) as LiveItem[];
    }
    if (filter !== "all") out = out.filter((it) => it.kind === filter);
    if (selected) {
      const name = selected.name_he;
      out = out.filter((it) =>
        it.kind === "post"
          ? it.handle?.toLowerCase() === selected.handle.toLowerCase()
          : `${it.title ?? ""} ${it.text} ${it.edit?.facts ?? ""}`.includes(name.split(" ").slice(-1)[0]),
      );
    }
    return out;
  }, [feed.items, feed.updatedAt, filter, selected, sort, now]);

  const pendingCount = pending
    ? pending.items.filter((i) => !knownIds.current.has(i.id)).length
    : 0;
  const todayKey = now ? dayKey(new Date(now).toISOString()) : null;

  let lastDay = "";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {([
          { id: "interest", label: "לפי עניין" },
          { id: "time", label: "הכול, כרונולוגי" },
        ] as const).map((m) => (
          <button
            key={m.id}
            onClick={() => {
              setSort(m.id);
              setShown(40);
            }}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition-all ${
              sort === m.id
                ? "bg-brand text-white shadow-sm"
                : "bg-card text-ink-soft hover:bg-brand-wash hover:text-brand-deep"
            }`}
          >
            {m.label}
          </button>
        ))}
        <span className="h-5 w-px bg-line" />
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

      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1" aria-label="סינון לפי משתתף">
        {participants.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              setWho(who === p.id ? null : p.id);
              setShown(40);
            }}
            title={`${p.name_he}${p.party_he ? ` · ${p.party_he}` : ""}`}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border py-0.5 pl-2.5 pr-0.5 text-xs font-bold transition-all ${
              who === p.id
                ? "border-brand bg-brand-wash text-brand-deep"
                : "border-line bg-card text-ink-soft hover:border-brand"
            }`}
          >
            {p.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.avatar} alt="" className="h-7 w-7 rounded-full" loading="lazy" />
            ) : (
              <span className="h-7 w-7 rounded-full bg-brand-wash" />
            )}
            {p.name_he.split(" ").slice(-1)[0]}
          </button>
        ))}
        {who && (
          <button
            onClick={() => setWho(null)}
            className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold text-coral-deep hover:bg-coral/10"
          >
            נקה ✕
          </button>
        )}
      </div>

      {pendingCount > 0 && (
        <button
          onClick={applyPending}
          className="mb-3 w-full rounded-full bg-brand px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-brand-deep"
        >
          {pendingCount === 1 ? "פריט חדש אחד" : `${pendingCount} פריטים חדשים`} · להצגה
        </button>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center text-ink-soft">
          {selected
            ? `אין עדיין פריטים של ${selected.name_he} בחתך הזה.`
            : "עוד אין פריטים בפיד. האיסוף רץ כל 20 דקות, הפריטים הראשונים בדרך."}
        </div>
      ) : (
        <ol className="space-y-3">
          {items.slice(0, shown).map((it) => {
            const day = dayKey(it.date);
            const sep = sort === "time" && todayKey && day !== lastDay;
            lastDay = day;
            return (
              <li key={it.id}>
                {sep && (
                  <div className="mb-3 mt-5 flex items-center gap-3 first:mt-0">
                    <span className="text-sm font-black text-ink">{dayLabel(day, todayKey)}</span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                )}
                <article className="rounded-2xl border border-line bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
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
                        <p
                          className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink"
                          dir="auto"
                        >
                          {sort === "interest" && it.edit?.facts ? it.edit.facts : it.text}
                        </p>
                        {sort === "interest" && it.edit?.facts && (
                          <a
                            href={it.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-block text-xs font-bold text-brand hover:text-brand-deep"
                          >
                            הציוץ המלא ↗
                          </a>
                        )}
                        <AlsoChips item={it} />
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
                      {sort === "interest" && it.edit?.facts ? (
                        <>
                          <p className="mt-1 font-bold leading-snug text-ink">{it.edit.facts}</p>
                          <a
                            href={it.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-block text-xs font-bold text-brand hover:text-brand-deep"
                          >
                            לכתבה המלאה ↗
                          </a>
                        </>
                      ) : (
                        <>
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
                          {!it.edit && sort === "time" && (
                            <span className="mt-1 inline-block rounded-full bg-ink/5 px-2 py-0.5 text-[11px] font-bold text-ink-faint">
                              גולמי, טרם נערך
                            </span>
                          )}
                        </>
                      )}
                      <AlsoChips item={it} />
                    </div>
                  )}
                </article>
              </li>
            );
          })}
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
