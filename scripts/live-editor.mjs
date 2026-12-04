// The local content editor for the live coalition feed. Pulls unedited items
// from the blob feed, has headless Claude (claude -p, haiku) rewrite each into
// dry attributed facts with a public-interest score and a topic key, and
// writes the verdicts back. Runs every 20 minutes from launchd
// (com.razkaplan.elections-editor) and exits quietly when there is nothing to
// do or when the collector is stopped.
//
//   node scripts/live-editor.mjs            edit up to BATCH pending items
//   node scripts/live-editor.mjs --dry      print the verdicts, write nothing
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = join(ROOT, "app");
const BATCH = 40;
const CLAUDE = process.env.CLAUDE_BIN || `${process.env.HOME}/.local/bin/claude`;

for (const line of readFileSync(join(APP, ".env.local"), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const { readFeed, readState, writeFeed } = await import(
  join(APP, "lib/live/store.mjs")
);
const { applyEdits, israelDayKey, mergeFeed, pendingEdits, rankFeed } = await import(
  join(APP, "lib/live/core.mjs")
);

const CHARTER = `אתה עורך תוכן בכיר בדסק חדשות ניטרלי שמסקר את המשא ומתן הקואליציוני בישראל (דצמבר 2026). קיבלת פריטים גולמיים: כותרות מאתרי חדשות (לכל אתר קו מערכתי משלו) וציוצים של פוליטיקאים (ספין מעצם טבעם). עבודתך, לכל פריט:

1. keep: האם לפרסם. false לכל מה שאינו חדשות על הרכבת הממשלה והמערכת הפוליטית: טורי דעה ופרשנות, תגובות ופרשנות של עיתונאים, מגישים, פרשנים, רבנים שאינם צד במו"מ ויועצים לשעבר (גם כשהם מצוטטים בשם), רכילות, ספין של "מקורבים" בעילום שם בלי תוכן חדשותי, קריאות גנאי, נושאים צדדיים (תביעות דיבה, מזג אוויר, ספורט, חו"ל), וציוץ שהוא רק תעמולה בלי מידע. בנוסף false לכותרת קליקבייט שהעובדה המרכזית שלה אינה מופיעה בפריט עצמו: אם אינך יכול לכתוב facts עם מידע ממשי, אל תפרסם. ספק סביר על חשיבות (לא על אופי הפריט): keep=true עם interest נמוך.

2. facts: שכתוב לעברית עניינית ויבשה, משפט אחד עד שניים (עד 220 תווים). מי עשה/אמר מה, מתי, ומה המשמעות המעשית. חובה:
   - כל טענה מיוחסת: "לדברי X", "לפי דיווח ב-Y", "מקורב ל-Z טען".
   - בלי מילות מסגור ורגש: דרמה, פצצה, מפתיע, מביך, הזוי, מתפוצץ, מחזקים, הלם.
   - בלי שיפוט ערכי ובלי אירוניה. גם לא בציטוט, אלא אם הציטוט עצמו הוא החדשה, ואז במירכאות עם ייחוס.
   - מספרים ועובדות בדוקות בלבד מתוך הפריט עצמו, בלי השלמות מהידע שלך.
   - שמות מפלגות וגופים בשמם הרשמי, בלי כינויים. שם כלי תקשורת במירכאות: לפי "הארץ", לפי דיווח ב"סרוגים".
   - לעולם אל תנסח שיפוט או מסקנה ערכית של הכותב כעובדה. אם אין בפריט עובדה, הפריט נפסל.

3. interest: עניין ציבורי 0-100. גבוה (70+): הכרעות והתקדמות ממשית במו"מ, הודעות רשמיות של ראשי מפלגות והנשיא, מתווים וסעיפי הסכמים, לוחות זמנים של המנדט. בינוני (40-69): תגובות פוליטיקאים מהשורה הראשונה, פרטי מו"מ מדווחים. נמוך (1-39): הערכות, אווירה, תגובות משניות.

4. topic: מזהה אשכול קצר באנגלית (kebab-case, שתיים-שלוש מילים לכל היותר) לסיפור, כך שסיקור של אותו אירוע מכמה מקורות יקבל אותו topic. השתמש קודם כול באשכול קיים מהרשימה שתקבל; צור חדש רק לסיפור חדש באמת.

ענה אך ורק JSON תקין: {"edits":[{"id":"...","keep":true,"facts":"...","interest":55,"topic":"..."}]} עבור כל פריט שקיבלת, באותו סדר, בלי טקסט נוסף.`;

const state = await readState();
if (state.stopped) {
  console.log("collector stopped; editor idle");
  process.exit(0);
}

const feed = await readFeed();
const pending = pendingEdits(feed.items, BATCH);
const today = israelDayKey(new Date().toISOString());
const digestStale =
  feed.digest?.date !== today ||
  Date.now() - new Date(feed.digest?.at ?? 0).getTime() > 2 * 3600000;

// Quiet-hour watch: the feed should not go silent for more than an hour
// while there is any raw material to judge.
const QUIET_MS = 55 * 60000;
// The hourly guarantee applies to Israel waking hours only; nights flow naturally.
const ilHour = Number(
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jerusalem" }).format(new Date()),
);
const nightIL = ilHour < 7;
const NEVER_RESCUE = new Set(["off-topic", "opinion", "photo", "congrats"]);
const lastKeptMs = Math.max(
  0,
  ...feed.items.filter((it) => it.edit?.keep).map((it) => new Date(it.date).getTime()),
);
const quiet = !nightIL && Date.now() - lastKeptMs > QUIET_MS;
const rescuePool = quiet && pending.length === 0
  ? feed.items
      .filter(
        (it) =>
          it.edit &&
          !it.edit.keep &&
          !NEVER_RESCUE.has(it.edit.topic) &&
          Date.now() - new Date(it.date).getTime() < 6 * 3600000,
      )
      .slice(0, 8)
  : [];
if (pending.length === 0 && !digestStale && rescuePool.length === 0) {
  console.log("nothing to edit" + (quiet ? " (quiet hour, no rescue candidates)" : ""));
  process.exit(0);
}

function runClaude(prompt) {
  const raw = execFileSync(
    CLAUDE,
    ["-p", "--model", "sonnet", "--output-format", "text"],
    { input: prompt, encoding: "utf8", timeout: 600000, maxBuffer: 10 * 1024 * 1024 },
  );
  return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
}

/** 3-4 dry bullets summarizing today's kept items, most important first. */
function buildDigest(items) {
  const todays = rankFeed(
    items.filter((it) => it.edit?.keep && israelDayKey(it.date) === today),
  ).slice(0, 25);
  if (todays.length < 3) return null;
  const lines = todays.map((it) => `- (${it.edit.interest}) ${it.edit.facts}`);
  const { bullets } = runClaude(
    `אתה עורך ראשי בדסק חדשות ניטרלי. לפניך שורות העובדות שפורסמו היום על המשא ומתן הקואליציוני בישראל, עם ציון עניין. כתוב "סיכום היום" בשלוש עד ארבע נקודות, מהחשובה ביותר ומטה: כל נקודה משפט אחד יבש ומיוחס, עד 130 תווים, בלי מילות מסגור ורגש, בלי כפילויות, ועם איחוד של שורות שחוזרות על אותו סיפור. ענה אך ורק JSON תקין: {"bullets":["...","..."]}.

${lines.join("\n")}`,
  );
  if (!Array.isArray(bullets) || bullets.length < 2) return null;
  return { date: today, at: new Date().toISOString(), bullets: bullets.slice(0, 4) };
}

const knownTopics = [
  ...new Set(
    feed.items
      .filter((it) => it.edit?.keep && it.edit.topic)
      .map((it) => it.edit.topic),
  ),
].slice(0, 60);

const payload = pending.map((it) => ({
  id: it.id,
  kind: it.kind,
  who: it.kind === "post" ? `${it.author} (${it.party ?? ""})` : it.sourceName ?? it.source,
  title: it.title ?? null,
  text: (it.text ?? "").slice(0, 600),
  date: it.date,
}));

const t0 = Date.now();
let edits = [];
if (pending.length > 0) {
  const quietNote = quiet
    ? "\n\nהערה: הפיד שקט מעל שעה. ודא שלפחות פריט אחד מהאצווה נשמר, החדשותי והמבוסס ביותר, גם אם גבולי, עם interest אמיתי (נמוך אם מגיע לו נמוך)."
    : "";
  const prompt = `${CHARTER}${quietNote}\n\nאשכולות קיימים לשימוש חוזר: ${knownTopics.join(", ")}\n\nהפריטים:\n${JSON.stringify(payload, null, 1)}`;
  const out = runClaude(prompt);
  if (!Array.isArray(out.edits)) throw new Error("editor returned no edits");
  edits = out.edits;
} else if (rescuePool.length > 0) {
  // Quiet hour with nothing new: re-judge recently rejected borderline items
  // and promote the single most defensible one.
  const rp = rescuePool.map((it) => ({
    id: it.id,
    kind: it.kind,
    who: it.kind === "post" ? `${it.author} (${it.party ?? ""})` : it.sourceName ?? it.source,
    title: it.title ?? null,
    text: (it.text ?? "").slice(0, 600),
    date: it.date,
  }));
  const out = runClaude(
    `${CHARTER}\n\nהפיד שקט מעל שעה ואין פריטים חדשים. לפניך פריטים שנפסלו קודם כגבוליים. בחר את האחד (ורק אחד) שהכי קרוב לחדשות ממשיות ושמור אותו עם facts ראויות ו-interest אמיתי; לכל השאר החזר keep=false. אם אף אחד אינו ראוי בשום אופן, החזר את כולם keep=false.\n\nהפריטים:\n${JSON.stringify(rp, null, 1)}`,
  );
  if (Array.isArray(out.edits)) edits = out.edits;
}
const known = new Set([...pending, ...rescuePool].map((i) => i.id));
const valid = edits.filter(
  (e) => known.has(e.id) && typeof e.keep === "boolean" && (e.keep === false || (e.facts && e.topic)),
);
console.log(
  `edited ${valid.length}/${pending.length}${rescuePool.length ? ` (rescue pool ${rescuePool.length})` : ""} in ${Math.round((Date.now() - t0) / 1000)}s`,
);

if (process.argv.includes("--dry")) {
  console.log(JSON.stringify(valid, null, 1));
  process.exit(0);
}

// Re-read before writing so a collector cycle that ran meanwhile is kept.
const fresh = await readFeed();
const merged = mergeFeed(fresh.items, [], 800);
const updated = applyEdits(merged, valid);
let digest = fresh.digest;
try {
  digest = buildDigest(updated) ?? digest;
} catch (err) {
  console.error("digest failed:", String(err).slice(0, 200));
}
await writeFeed({ updatedAt: new Date().toISOString(), items: updated, digest });

appendFileSync(
  join(ROOT, "metrics/ledger.jsonl"),
  JSON.stringify({
    at: new Date().toISOString(),
    actor: "live-editor",
    action: "claude.headless.edit",
    digest: Boolean(digest && digest.at > new Date(t0).toISOString()),
    model: "sonnet",
    items: valid.length,
    dropped: valid.filter((e) => !e.keep).length,
    seconds: Math.round((Date.now() - t0) / 1000),
  }) + "\n",
);
console.log("written to blob");
