"use client";

/* The five-day coalition drama as a viral paper-cut collage reel (1080x1920):
 * photo stickers with torn white borders, stop-motion wobble, slamming stamps,
 * paper-scrap headlines and torn-sheet scene transitions. Deterministic:
 * window.__seek(s) renders the exact frame for scripts/render_video.mjs.
 * Scene lengths come from the narration durations (?d=..., seconds). */

import { useEffect, useRef, useState } from "react";

const W = 1080;
const H = 1920;
const LEAD_IN = 0.5;
const GAP = 0.45;
const TAIL = 1.0;
const DEFAULT_D = [9.6, 11.6, 9.7, 7.5, 12.0, 13.2];

const PAPER = "#faf6ee";
const INK = "#1c1832";
const SOFT = "#55506e";
const CORAL = "#ff4d6d";
const RED = "#d63352";
const BRAND = "#5a31f4";
const SUN = "#ffc53d";
const TEAL = "#0e8f7f";
const VIOLET = "#7c5cff";
const BLUE = "#4a6bdb";
const GREEN = "#2e9e5b";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x: number) => {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
const backOut = (x: number) => {
  const c = clamp(x);
  const k = 1.95;
  return 1 + (k + 1) * Math.pow(c - 1, 3) + k * Math.pow(c - 1, 2);
};
/** Slam: starts huge, lands with a thud. */
const slam = (x: number) => {
  const c = clamp(x);
  return 2.6 - 1.6 * easeOut(c);
};
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

const srand = (seed: number) => {
  const x = Math.sin(seed * 999.173) * 43758.5453;
  return x - Math.floor(x);
};

/** Stop-motion wobble, stepped at 8fps. */
function wob(seed: number, t: number, rot = 2.4, px = 4) {
  const f = Math.floor(t * 8);
  return {
    r: (srand(seed + f * 1.7) - 0.5) * 2 * rot,
    x: (srand(seed * 3.1 + f) - 0.5) * 2 * px,
    y: (srand(seed * 7.3 + f) - 0.5) * 2 * px,
  };
}

/** Slow continuous drift so no frame is ever static. */
function drift(seed: number, t: number, px = 9, rot = 1.8) {
  return {
    x: Math.sin(t * 0.55 + seed * 2.1) * px,
    y: Math.cos(t * 0.45 + seed * 1.3) * px * 0.7,
    r: Math.sin(t * 0.38 + seed) * rot,
  };
}

/** Jagged torn-paper polygon (percent clip-path). */
function torn(seed: number, teeth = 11, rough = 3.5): string {
  const pts: string[] = [];
  const j = (s: number) => (srand(seed + s) * rough).toFixed(2);
  for (let i = 0; i <= teeth; i++) pts.push(`${((i / teeth) * 100).toFixed(1)}% ${j(i)}%`);
  for (let i = 1; i <= teeth; i++) pts.push(`${(100 - Number(j(i + 20))).toFixed(2)}% ${((i / teeth) * 100).toFixed(1)}%`);
  for (let i = teeth - 1; i >= 0; i--) pts.push(`${((i / teeth) * 100).toFixed(1)}% ${(100 - Number(j(i + 40))).toFixed(2)}%`);
  for (let i = teeth - 1; i >= 1; i--) pts.push(`${j(i + 60)}% ${((i / teeth) * 100).toFixed(1)}%`);
  return `polygon(${pts.join(",")})`;
}

function timeline(d: number[]) {
  const scenes: [number, number][] = [];
  let t = LEAD_IN;
  for (const x of d) {
    scenes.push([t, t + x + GAP]);
    t += x + GAP;
  }
  return { scenes, duration: t + TAIL };
}

const DAYS = ["29.11", "1.12", "2.12", "3.12", "6.12"];
const SCENE_DAY = [-1, 0, 1, 2, 3, 4];
const TEAR_COLORS = [VIOLET, RED, SUN, INK, TEAL, BRAND];

const CAPTIONS: { date: string; lines: [string, string?] }[] = [
  { date: "5 ימים", lines: ["המפלגה של בנט", "זרקה את בנט"] },
  { date: "29.11", lines: ["האחדות קרסה", "נתניהו רצה להישאר. איזנקוט: לא"] },
  { date: "1.12", lines: ["48 ביד", "חסרים 13 ל-61"] },
  { date: "2.12", lines: ["הקו האדום של בנט", "לא נשענים על המשותפת"] },
  { date: "3.12", lines: ["פוטש בביחד", "שישה ממשיכים בלעדיו"] },
  { date: "6.12", lines: ["השעון מתקתק", "המפתח אצל הרבנים"] },
];

/* ------------------------------------------------------------------ pieces */

function Sticker({
  src,
  name,
  x,
  y,
  w,
  rot = 0,
  seed,
  t,
  p,
  beat,
  gray = 0,
  fall = 0,
  nameBg = "#ffffff",
}: {
  src: string;
  name: string;
  x: number;
  y: number;
  w: number;
  rot?: number;
  seed: number;
  t: number;
  p: number;
  beat: number;
  gray?: number;
  fall?: number;
  nameBg?: string;
}) {
  const q = backOut(clamp((p - beat) / 0.1));
  if (q <= 0.001) return null;
  const wb = wob(seed, t);
  const dr = drift(seed, t);
  const fx = fall * -420;
  const fy = fall * 620;
  const fr = fall * -38;
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - w / 2,
        width: w,
        transform: `translate(${wb.x + dr.x + fx}px, ${wb.y + dr.y + fy}px) rotate(${rot + wb.r + dr.r + fr}deg) scale(${Math.max(q, 0.001)})`,
        filter: `grayscale(${gray})`,
        zIndex: 5,
      }}
    >
      <div
        style={{
          background: "#ffffff",
          padding: 14,
          clipPath: torn(seed, 12, 3),
          boxShadow: "0 18px 30px rgba(28,24,50,.28)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={name} style={{ width: "100%", display: "block" }} />
      </div>
      <div
        style={{
          position: "absolute",
          bottom: -16,
          right: "50%",
          transform: `translateX(50%) rotate(${wb.r * 0.6 - 2}deg)`,
          background: nameBg,
          color: INK,
          clipPath: torn(seed + 9, 8, 7),
          padding: "8px 22px 10px",
          fontWeight: 900,
          fontSize: 30,
          whiteSpace: "nowrap",
          boxShadow: "0 8px 16px rgba(28,24,50,.25)",
        }}
      >
        {name}
      </div>
    </div>
  );
}

function Scrap({
  text,
  x,
  y,
  rot = 0,
  bg = "#ffffff",
  color = INK,
  size = 40,
  seed,
  t,
  p,
  beat,
  from = "right",
}: {
  text: string;
  x: number;
  y: number;
  rot?: number;
  bg?: string;
  color?: string;
  size?: number;
  seed: number;
  t: number;
  p: number;
  beat: number;
  from?: "left" | "right" | "top";
}) {
  const q = backOut(clamp((p - beat) / 0.09));
  if (q <= 0.001) return null;
  const wb = wob(seed, t, 1.6, 3);
  const dr = drift(seed, t, 6, 1.4);
  const off = (1 - easeOut(clamp((p - beat) / 0.09))) * 300;
  const dx = from === "left" ? -off : from === "right" ? off : 0;
  const dy = from === "top" ? -off : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(calc(-50% + ${dx + wb.x + dr.x}px), ${dy + wb.y + dr.y}px) rotate(${rot + wb.r + dr.r}deg) scale(${q})`,
        background: bg,
        color,
        clipPath: torn(seed, 10, 6),
        padding: "14px 34px 18px",
        fontFamily: "var(--font-display)",
        fontSize: size,
        whiteSpace: "nowrap",
        boxShadow: "0 12px 22px rgba(28,24,50,.25)",
        zIndex: 8,
      }}
    >
      {text}
    </div>
  );
}

function Stamp({
  text,
  x,
  y,
  rot = -8,
  color = RED,
  size = 110,
  p,
  beat,
}: {
  text: string;
  x: number;
  y: number;
  rot?: number;
  color?: string;
  size?: number;
  p: number;
  beat: number;
}) {
  const q = clamp((p - beat) / 0.07);
  if (q <= 0.001) return null;
  const s = slam(q);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(-50%, -50%) rotate(${rot}deg) scale(${s})`,
        opacity: Math.min(q * 3, 1),
        border: `10px solid ${color}`,
        color,
        padding: "6px 34px 14px",
        fontFamily: "var(--font-display)",
        fontSize: size,
        lineHeight: 1,
        whiteSpace: "nowrap",
        background: "rgba(250,246,238,.75)",
        boxShadow: q > 0.9 ? "0 10px 30px rgba(214,51,82,.25)" : "none",
        zIndex: 20,
      }}
    >
      {text}
    </div>
  );
}

/** Small violet paper person for the six rebels. */
function PaperPerson({ x, y, seed, t, p, beat, scale = 1 }: { x: number; y: number; seed: number; t: number; p: number; beat: number; scale?: number }) {
  const q = backOut(clamp((p - beat) / 0.1));
  if (q <= 0.001) return null;
  const wb = wob(seed, t, 3.5, 3);
  const march = Math.sin(Math.floor(t * 8) * 1.4 + seed) * 4;
  return (
    <svg
      width={120 * scale}
      height={160 * scale}
      viewBox="0 0 120 160"
      style={{
        position: "absolute",
        left: x - 60 * scale,
        top: y - 80 * scale + march,
        transform: `rotate(${wb.r}deg) scale(${q})`,
        filter: "drop-shadow(0 10px 14px rgba(28,24,50,.3))",
        zIndex: 6,
      }}
    >
      <circle cx="60" cy="38" r="30" fill="#fff" />
      <circle cx="60" cy="38" r="24" fill={VIOLET} />
      <path d="M22 158 L36 76 Q60 62 84 76 L98 158 Z" fill="#fff" />
      <path d="M30 152 L42 82 Q60 70 78 82 L90 152 Z" fill={VIOLET} />
    </svg>
  );
}

/* ---------------------------------------------------------------- the film */

export default function RecapVideo() {
  const [t, setT] = useState(0);
  const [scale, setScale] = useState(1);
  const [d, setD] = useState<number[]>(DEFAULT_D);
  const tlRef = useRef(timeline(DEFAULT_D));
  const { scenes } = tlRef.current;

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const dq = q.get("d")?.split(",").map(Number);
    const dd = dq && dq.length === DEFAULT_D.length && dq.every((x) => x > 0) ? dq : DEFAULT_D;
    setD(dd);
    tlRef.current = timeline(dd);
    const w = window as unknown as { __seek: (s: number) => void; __duration: number };
    w.__seek = (s: number) => setT(s);
    w.__duration = tlRef.current.duration;
    const fit = () => setScale(Math.min(innerWidth / W, innerHeight / H));
    fit();
    addEventListener("resize", fit);
    let raf = 0;
    if (!q.has("render")) {
      const t0 = performance.now();
      const loop = () => {
        setT(((performance.now() - t0) / 1000) % tlRef.current.duration);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
    };
  }, []);

  let si = 0;
  let p = 0;
  for (let i = 0; i < scenes.length; i++) {
    const [a, b] = scenes[i];
    if (t >= a || i === 0) {
      si = i;
      p = clamp((t - a) / (b - a));
    }
  }

  // Living camera: per-scene segments; each segment is a hard cut to a new
  // framing (origin) with its own continuous zoom, plus a kick on every beat.
  const CAMS: [number, number, number, string][][] = [
    [[0, 1.02, 1.1, "50% 38%"], [0.5, 1.16, 1.06, "50% 58%"]],
    [[0, 1.04, 1.12, "35% 40%"], [0.4, 1.16, 1.05, "65% 50%"], [0.66, 1.1, 1.2, "55% 58%"]],
    [[0, 1.02, 1.1, "50% 34%"], [0.34, 1.18, 1.06, "50% 55%"], [0.7, 1.08, 1.16, "45% 68%"]],
    [[0, 1.04, 1.12, "62% 34%"], [0.36, 1.16, 1.04, "45% 52%"], [0.62, 1.08, 1.15, "50% 62%"]],
    [[0, 1.14, 1.02, "50% 26%"], [0.4, 1.06, 1.16, "38% 50%"], [0.7, 1.08, 1.16, "58% 58%"]],
    [[0, 1.0, 1.08, "50% 40%"], [0.52, 1.0, 1.06, "50% 50%"]],
  ];
  const segs = CAMS[si];
  let seg = segs[0];
  let segEnd = 1;
  for (let i = 0; i < segs.length; i++) {
    if (p >= segs[i][0]) {
      seg = segs[i];
      segEnd = i + 1 < segs.length ? segs[i + 1][0] : 1;
    }
  }
  const segP = clamp((p - seg[0]) / Math.max(segEnd - seg[0], 0.001));
  let punch = lerp(seg[1], seg[2], segP);
  const origin = seg[3];
  const BEATS: number[][] = [
    [0.08, 0.38, 0.6, 0.78],
    [0.06, 0.14, 0.3, 0.66],
    [0.06, 0.34, 0.46, 0.58, 0.74],
    [0.08, 0.36, 0.62],
    [0.05, 0.14, 0.42, 0.52, 0.72],
    [0.06, 0.26, 0.36, 0.52],
  ];
  for (const b of BEATS[si]) {
    if (p >= b) punch += 0.034 - 0.034 * easeOut(clamp((p - b) / 0.16));
  }

  const cap = CAPTIONS[si];
  const capQ = backOut(clamp((p - 0.04) / 0.1));

  // Torn-sheet transition around each boundary.
  let tear: { color: string; y: number; flip: boolean } | null = null;
  for (let i = 1; i < scenes.length; i++) {
    const b = scenes[i][0];
    const span = 0.42;
    if (t > b - span && t < b + span) {
      const u = (t - (b - span)) / (2 * span);
      const flip = i % 2 === 0;
      const y = u < 0.5 ? lerp(100, 0, easeInOut(u / 0.5)) : lerp(0, -115, easeInOut((u - 0.5) / 0.5));
      tear = { color: TEAR_COLORS[i % TEAR_COLORS.length], y: flip ? -y : y, flip };
      break;
    }
  }

  const endCard = si === 5 && p > 0.52;
  const P = (id: string) => `/people/${id}.jpg`;
  const halftone =
    "radial-gradient(rgba(28,24,50,.05) 1.6px, transparent 1.6px)";

  return (
    <div style={{ width: "100vw", height: "100vh", overflow: "hidden", background: PAPER, position: "relative" }}>
      <div
        style={{
          width: W,
          height: H,
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: `translate(-50%, -50%) scale(${scale})`,
          overflow: "hidden",
          background: PAPER,
        }}
        dir="rtl"
      >
        {/* paper backdrop: halftone + big tinted torn sheets */}
        <div style={{ position: "absolute", inset: 0, backgroundImage: halftone, backgroundSize: "26px 26px" }} />
        <div
          style={{
            position: "absolute",
            left: -60 + Math.sin(t * 0.3) * 36,
            top: 420 + Math.cos(t * 0.26) * 26,
            width: W + 120,
            height: 760,
            background: [SUN, BLUE, TEAL, RED, VIOLET, BRAND][si] + "22",
            clipPath: torn(31 + si, 14, 4),
            transform: `rotate(${(si % 2 ? 2 : -2) + Math.sin(t * 0.2) * 1.2}deg)`,
          }}
        />

        {/* collage stage with punch zoom */}
        <div style={{ position: "absolute", inset: 0, transform: `scale(${punch})`, transformOrigin: origin }}>
          {si === 0 && (
            <>
              {/* ביחד banner tearing in two behind Bennett */}
              {([0, 1] as const).map((half) => {
                const tq = easeOut(clamp((p - 0.38) / 0.18));
                const dir = half === 0 ? -1 : 1;
                return (
                  <div
                    key={half}
                    style={{
                      position: "absolute",
                      left: half === 0 ? 70 : 540,
                      top: 560,
                      width: 470,
                      height: 230,
                      background: VIOLET,
                      clipPath: torn(77 + half, 12, 8),
                      transform: `translate(${dir * tq * 150}px, ${tq * (half ? 90 : -40)}px) rotate(${dir * (4 + tq * 14)}deg)`,
                      display: "grid",
                      placeItems: "center",
                      fontFamily: "var(--font-display)",
                      fontSize: 150,
                      color: "#fff",
                      overflow: "hidden",
                      zIndex: 2,
                      boxShadow: "0 16px 30px rgba(28,24,50,.3)",
                    }}
                  >
                    <span style={{ transform: `translateX(${half === 0 ? 115 : -115}px)` }}>ביחד</span>
                  </div>
                );
              })}
              <Sticker src={P("naftalibennett")} name="נפתלי בנט" x={540} y={700} w={430} rot={clamp((p - 0.38) / 0.2) * 7 - 2} seed={11} t={t} p={p} beat={0.08} />
              <Scrap text="5 ימים של דרמה" x={540} y={1120} rot={-3} bg={INK} color={SUN} size={62} seed={21} t={t} p={p} beat={0.6} />
              <Scrap text="בדקה אחת" x={760} y={1250} rot={5} bg={CORAL} color="#fff" size={46} seed={22} t={t} p={p} beat={0.78} from="left" />
            </>
          )}

          {si === 1 && (
            <>
              <Sticker src={P("netanyahu")} name="נתניהו" x={310} y={640} w={380} rot={-5} seed={31} t={t} p={p} beat={0.06} />
              <Sticker src={P("gadi_eisenkot")} name="איזנקוט" x={790} y={880} w={380} rot={5} seed={32} t={t} p={p} beat={0.14} />
              {/* lightning between them */}
              {p > 0.24 && (
                <svg width={340} height={300} viewBox="0 0 340 300" style={{ position: "absolute", left: 390, top: 620, zIndex: 7, transform: `rotate(${wob(44, t, 3).r}deg)` }}>
                  <path d="M300 10 L160 120 L220 140 L40 290 L130 160 L70 140 Z" fill={SUN} stroke={INK} strokeWidth="7" />
                </svg>
              )}
              <Scrap text="רוטציה. אני ראשון." x={330} y={960} rot={-4} seed={41} t={t} p={p} beat={0.3} size={44} />
              <Scrap text="עד סיום המתיחות עם איראן" x={400} y={1080} rot={2} seed={42} t={t} p={p} beat={0.42} size={34} bg={PAPER} />
              <Stamp text="לא." x={700} y={1130} color={RED} size={170} p={p} beat={0.66} rot={-10} />
            </>
          )}

          {si === 2 && (
            <>
              <Sticker src={P("gadi_eisenkot")} name="איזנקוט" x={540} y={620} w={400} rot={-2} seed={51} t={t} p={p} beat={0.06} />
              <div
                style={{
                  position: "absolute",
                  left: 540,
                  top: 1050,
                  transform: `translateX(-50%) rotate(-5deg) scale(${slam(clamp((p - 0.34) / 0.08))})`,
                  opacity: p > 0.34 ? 1 : 0,
                  background: SUN,
                  clipPath: torn(55, 10, 5),
                  padding: "10px 70px 30px",
                  fontFamily: "var(--font-display)",
                  fontSize: 290,
                  lineHeight: 1,
                  color: INK,
                  zIndex: 9,
                  boxShadow: "0 20px 36px rgba(28,24,50,.3)",
                }}
              >
                48
              </div>
              <Scrap text="ישר" x={240} y={880} rot={-7} bg={TEAL} color="#fff" seed={61} t={t} p={p} beat={0.46} from="left" />
              <Scrap text="ביחד" x={850} y={860} rot={6} bg={VIOLET} color="#fff" seed={62} t={t} p={p} beat={0.52} />
              <Scrap text="הדמוקרטים" x={280} y={1240} rot={4} bg={TEAL} color="#fff" seed={63} t={t} p={p} beat={0.58} from="left" />
              <Scrap text="ישראל ביתנו" x={820} y={1255} rot={-5} bg={TEAL} color="#fff" seed={64} t={t} p={p} beat={0.64} />
              <Stamp text="חסרים 13" x={540} y={1480} color={RED} size={92} p={p} beat={0.74} rot={6} />
            </>
          )}

          {si === 3 && (
            <>
              <Sticker src={P("naftalibennett")} name="בנט" x={720} y={600} w={400} rot={3} seed={71} t={t} p={p} beat={0.08} />
              <Sticker src={P("ayodeh")} name="איימן עודה" x={280} y={1150} w={300} rot={-6} seed={72} t={t} p={p} beat={0.2} gray={easeInOut(clamp((p - 0.5) / 0.25))} />
              {/* the red line itself: a torn red strip slamming diagonally */}
              <div
                style={{
                  position: "absolute",
                  left: -80,
                  top: 880,
                  width: W + 160,
                  height: 150,
                  background: RED,
                  clipPath: torn(75, 16, 9),
                  transform: `rotate(-9deg) scaleX(${easeOut(clamp((p - 0.36) / 0.12))})`,
                  transformOrigin: "100% 50%",
                  display: "grid",
                  placeItems: "center",
                  color: "#fff",
                  fontFamily: "var(--font-display)",
                  fontSize: 86,
                  zIndex: 10,
                  boxShadow: "0 16px 30px rgba(214,51,82,.4)",
                }}
              >
                קו אדום: לא על גב המשותפת
              </div>
              <Stamp text="הגוש נתקע" x={560} y={1350} color={INK} size={100} p={p} beat={0.62} rot={-6} />
            </>
          )}

          {si === 4 && (
            <>
              <Stamp text="פוטש!" x={540} y={430} color={RED} size={230} p={p} beat={0.05} rot={-7} />
              <Sticker
                src={P("naftalibennett")}
                name="בנט"
                x={400}
                y={850}
                w={380}
                rot={0}
                seed={81}
                t={t}
                p={p}
                beat={0.14}
                fall={easeInOut(clamp((p - 0.4) / 0.3))}
                gray={easeInOut(clamp((p - 0.45) / 0.3))}
              />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <PaperPerson key={i} x={180 + i * 150} y={1270} seed={90 + i} t={t} p={p} beat={0.42 + i * 0.05} />
              ))}
              <Scrap text="ממשיכים בלעדיו" x={540} y={1130} rot={-3} bg={VIOLET} color="#fff" size={54} seed={97} t={t} p={p} beat={0.72} />
              <Scrap text='"אני נשאר"' x={270} y={620} rot={-8} bg="#fff" seed={98} t={t} p={p} beat={0.58} size={44} from="left" />
              <Sticker src={P("yairlapid")} name="לפיד" x={880} y={1060} w={260} rot={6} seed={82} t={t} p={p} beat={0.52} />
            </>
          )}

          {si === 5 && !endCard && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: 540,
                  top: 700,
                  transform: `translate(-50%,-50%) rotate(${wob(101, t, 1.5).r - 3}deg) scale(${backOut(clamp((p - 0.06) / 0.12))})`,
                  background: "#fff",
                  clipPath: torn(103, 11, 4),
                  padding: "40px 90px 60px",
                  textAlign: "center",
                  boxShadow: "0 22px 40px rgba(28,24,50,.3)",
                  zIndex: 6,
                }}
              >
                <div style={{ fontSize: 44, fontWeight: 900, color: RED }}>תום המנדט</div>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 300, lineHeight: 1, color: INK }}>6.12</div>
              </div>
              <Scrap text="המפתח אצל הרבנים" x={540} y={1130} rot={4} bg={INK} color={SUN} size={52} seed={111} t={t} p={p} beat={0.26} />
              <Sticker src={P("isaac_herzog")} name="הנשיא הרצוג" x={540} y={1250} w={260} rot={3} seed={113} t={t} p={p} beat={0.36} />
              <Scrap text="ארכה? עד 20.12" x={540} y={1415} rot={-4} seed={112} t={t} p={p} beat={0.44} size={40} from="left" />
            </>
          )}

          {endCard && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", zIndex: 30 }}>
              <div style={{ textAlign: "center", transform: `scale(${backOut(clamp((p - 0.52) / 0.12))})` }}>
                <div
                  style={{
                    background: "#fff",
                    clipPath: torn(121, 12, 4),
                    padding: "60px 80px 70px",
                    boxShadow: "0 24px 44px rgba(28,24,50,.3)",
                    transform: `rotate(${wob(120, t, 1.2).r - 2}deg)`,
                  }}
                >
                  <div style={{ fontFamily: "var(--font-display)", fontSize: 76, color: INK, lineHeight: 1.15 }}>
                    כל ציוץ. כל כותרת.
                    <br />
                    בשידור חי.
                  </div>
                  <div
                    style={{
                      marginTop: 40,
                      display: "inline-block",
                      background: BRAND,
                      color: "#fff",
                      clipPath: torn(122, 9, 6),
                      padding: "22px 54px 28px",
                      fontWeight: 900,
                      fontSize: 52,
                      direction: "ltr",
                    }}
                  >
                    elections.gtmascode.dev
                  </div>
                  <div style={{ fontSize: 36, color: SOFT, marginTop: 28, fontWeight: 800 }}>מתעדכן כל 20 דקות · RSS</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* top rail: paper day tags */}
        <div style={{ position: "absolute", top: 54, right: 44, left: 44, display: "flex", alignItems: "center", gap: 14, zIndex: 25 }}>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 44, color: INK }}>
            בחירות<span style={{ color: BRAND }}>26</span>
          </span>
          <div style={{ flex: 1, display: "flex", gap: 10, justifyContent: "center" }}>
            {DAYS.map((day, i) => {
              const active = SCENE_DAY[si] === i;
              const passed = SCENE_DAY[si] > i;
              const wb = wob(200 + i, t, active ? 3 : 0, active ? 2 : 0);
              return (
                <span
                  key={day}
                  style={{
                    background: active ? RED : passed ? INK : "#ffffff",
                    color: active || passed ? "#fff" : "#8d88a3",
                    clipPath: torn(210 + i, 7, 8),
                    padding: "8px 18px 12px",
                    fontWeight: 900,
                    fontSize: 30,
                    transform: `rotate(${(i % 2 ? 3 : -3) + wb.r}deg) scale(${active ? 1.18 : 1})`,
                    boxShadow: "0 6px 12px rgba(28,24,50,.18)",
                  }}
                >
                  {day}
                </span>
              );
            })}
          </div>
          <span style={{ display: "flex", alignItems: "center", gap: 8, color: RED, fontWeight: 900, fontSize: 28 }}>
            <span style={{ width: 14, height: 14, borderRadius: 99, background: RED, opacity: Math.floor(t * 2) % 2 ? 1 : 0.35 }} />
            שידור חי
          </span>
        </div>

        {/* bottom caption card */}
        {!endCard && (
          <div style={{ position: "absolute", right: 44, bottom: 90, left: 44, zIndex: 25, transform: `scale(${capQ * (1 + Math.sin(t * 1.1) * 0.006)}) rotate(${Math.sin(t * 0.5) * 0.5}deg)`, transformOrigin: "80% 100%" }}>
            <span
              style={{
                display: "inline-block",
                background: RED,
                color: "#fff",
                clipPath: torn(230 + si, 8, 7),
                padding: "8px 26px 12px",
                fontFamily: "var(--font-display)",
                fontSize: 44,
                transform: `rotate(-3deg)`,
              }}
            >
              {cap.date}
            </span>
            <div
              style={{
                marginTop: 14,
                background: "#ffffff",
                clipPath: torn(240 + si, 12, 3),
                padding: "26px 36px 34px",
                boxShadow: "0 18px 30px rgba(28,24,50,.22)",
              }}
            >
              <div style={{ fontFamily: "var(--font-display)", fontSize: 78, lineHeight: 1.08, color: INK }}>{cap.lines[0]}</div>
              {cap.lines[1] && (
                <div style={{ fontSize: 42, color: SOFT, marginTop: 8, fontWeight: 800 }}>{cap.lines[1]}</div>
              )}
            </div>
          </div>
        )}

        {/* torn-sheet scene transition */}
        {tear && (
          <div
            style={{
              position: "absolute",
              left: -40,
              top: 0,
              width: W + 80,
              height: H,
              background: tear.color,
              clipPath: torn(300, 18, 3),
              transform: `translateY(${tear.y}%) rotate(${tear.flip ? 1.5 : -1.5}deg) scale(1.08)`,
              zIndex: 40,
              boxShadow: "0 -30px 60px rgba(28,24,50,.35)",
            }}
          />
        )}
      </div>
    </div>
  );
}
