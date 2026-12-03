"use client";

/* The five-day coalition recap as a deterministic 3D film: 120 seat cubes
 * choreographed with three.js, photo cutouts of the protagonists, circle-wipe
 * transitions, Hebrew captions. Pure function of time: window.__seek(s)
 * renders the exact frame, so scripts/render_video.mjs can capture it frame
 * by frame (VIEWPORT=1280x720). Scene lengths come from the narration
 * durations (?d=..., seconds). */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const W = 1280;
const H = 720;
const LEAD_IN = 0.5;
const GAP = 0.7;
const TAIL = 1.2;
const DEFAULT_D = [10.2, 13.6, 12.4, 8.1, 15.7, 12.5];

const PAPER = "#faf6ee";
const INK = "#1c1832";
const SOFT = "#55506e";
const CORAL = "#d63352";
const BRAND = "#5a31f4";
const SUN = "#ffc53d";
const TEAL = "#0e8f7f";
const VIOLET = "#7c5cff";
const BLUE = "#4a6bdb";
const GREEN = "#2e9e5b";

// Blocs, laid out right to left around the hemicycle. Change-bloc parties are
// teal, B'Yachad violet so its split reads instantly, Netanyahu's bloc blue.
const GROUPS: { key: string; n: number; color: number }[] = [
  { key: "netanyahu", n: 53, color: 0x4a6bdb },
  { key: "raam", n: 8, color: 0x27835a },
  { key: "joint", n: 11, color: 0x2e9e5b },
  { key: "dem", n: 8, color: 0x15a596 },
  { key: "yb", n: 7, color: 0x15a596 },
  { key: "byachad", n: 12, color: 0x7c5cff },
  { key: "yashar", n: 21, color: 0x0e8f7f },
];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x: number) => {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
const backOut = (x: number) => {
  const c = clamp(x);
  const k = 1.70158;
  return 1 + (k + 1) * Math.pow(c - 1, 3) + k * Math.pow(c - 1, 2);
};
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

interface Seat {
  group: string;
  gi: number;
  home: [number, number, number];
}

/** Hemicycle slots, sorted by angle so groups form wedges. */
function buildSeats(): Seat[] {
  const rows = [
    { r: 6, n: 14 },
    { r: 7.1, n: 16 },
    { r: 8.2, n: 18 },
    { r: 9.3, n: 20 },
    { r: 10.4, n: 24 },
    { r: 11.5, n: 28 },
  ];
  const slots: { a: number; r: number }[] = [];
  for (const { r, n } of rows) {
    for (let i = 0; i < n; i++) {
      const a = 0.12 + ((Math.PI - 0.24) * i) / (n - 1);
      slots.push({ a, r });
    }
  }
  slots.sort((p, q) => p.a - q.a || p.r - q.r);
  const seats: Seat[] = [];
  let k = 0;
  for (const g of GROUPS) {
    for (let i = 0; i < g.n; i++, k++) {
      const { a, r } = slots[k];
      seats.push({ group: g.key, gi: i, home: [Math.cos(a) * r, 0, -4 - Math.sin(a) * r] });
    }
  }
  return seats;
}

/** 3-wide block grid position for the i-th cube of a group. */
function grid(i: number, cx: number, cz: number, cols = 3, gap = 1.05): [number, number, number] {
  const col = i % cols;
  const row = Math.floor(i / cols) % cols;
  const layer = Math.floor(i / (cols * cols));
  return [cx + (col - (cols - 1) / 2) * gap, 0.55 + row * gap, cz + layer * gap];
}

/** 8-wide wall position for the i-th cube of the 48-block. */
function wall(i: number, cx = 0, cz = -8): [number, number, number] {
  const col = i % 8;
  const row = Math.floor(i / 8);
  return [cx + (col - 3.5) * 1.1, 0.55 + row * 1.1, cz];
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

const CAPTIONS = [
  { date: "דצמבר 2026", title: "37 ימים בלי ממשלה", sub: "חמישה ימים שטלטלו את המשא ומתן" },
  { date: "29.11", title: "מגעי האחדות קרסו", sub: "רוטציה שבה נתניהו נשאר עד סיום המתיחות עם איראן? בגוש איזנקוט סירבו" },
  { date: "1.12", title: "הסכם ישר-ביחד", sub: "48 מנדטים חתומים. חסרים 13 ל-61, דרך רע\"מ ויהדות התורה" },
  { date: "2.12", title: "בנט מציב קו אדום", sub: "ביחד לא תתמוך בממשלת מיעוט שנשענת על הרשימה המשותפת" },
  { date: "3.12", title: "הפוטש בביחד", sub: "שישה ח\"כים ממשיכים במו\"מ בלי בנט. בנט: \"אני נשאר\"" },
  { date: "6.12", title: "קו הסיום", sub: "המנדט פג, ארכה אפשרית עד 20.12" },
];

const DAYS = ["29.11", "1.12", "2.12", "3.12", "6.12"];
const SCENE_DAY = [-1, 0, 1, 2, 3, 4];
const WIPE_COLORS = [BRAND, CORAL, VIOLET, SUN, INK, TEAL];
const WIPE_AT: [number, number][] = [
  [78, 22],
  [12, 80],
  [85, 75],
  [15, 18],
  [50, 85],
  [50, 50],
];

interface Cut {
  img: string;
  name: string;
  ring: string;
  x: number; // center, px
  y: number;
  size: number;
  enter: number; // p at which it pops in
  exit?: number;
  from: "left" | "right" | "top" | "bottom";
  tilt?: number;
  fall?: boolean; // Bennett's drop in the putsch scene
  grayAfter?: number;
}

const P = (id: string) => `/people/${id}.jpg`;

const CUTS: Cut[][] = [
  [
    { img: P("gadi_eisenkot"), name: "גדי איזנקוט", ring: TEAL, x: 640, y: 300, size: 230, enter: 0.1, from: "bottom" },
    { img: P("netanyahu"), name: "בנימין נתניהו", ring: BLUE, x: 390, y: 350, size: 180, enter: 0.2, from: "left", tilt: -7 },
    { img: P("naftalibennett"), name: "נפתלי בנט", ring: VIOLET, x: 890, y: 350, size: 180, enter: 0.3, from: "right", tilt: 7 },
  ],
  [
    { img: P("netanyahu"), name: "בנימין נתניהו", ring: BLUE, x: 330, y: 290, size: 260, enter: 0.06, from: "left", tilt: -6 },
    { img: P("gadi_eisenkot"), name: "גדי איזנקוט", ring: TEAL, x: 950, y: 290, size: 260, enter: 0.14, from: "right", tilt: 6 },
  ],
  [
    { img: P("gadi_eisenkot"), name: "גדי איזנקוט", ring: TEAL, x: 985, y: 280, size: 230, enter: 0.08, from: "right" },
    { img: P("yairlapid"), name: "יאיר לפיד", ring: VIOLET, x: 320, y: 240, size: 165, enter: 0.22, from: "left", tilt: -6 },
    { img: P("naftalibennett"), name: "נפתלי בנט", ring: VIOLET, x: 255, y: 430, size: 165, enter: 0.3, from: "left", tilt: 5 },
  ],
  [
    { img: P("naftalibennett"), name: "נפתלי בנט", ring: CORAL, x: 930, y: 290, size: 280, enter: 0.07, from: "right", tilt: 4 },
    { img: P("AyOdeh".toLowerCase()), name: "איימן עודה", ring: GREEN, x: 290, y: 320, size: 200, enter: 0.2, from: "left", tilt: -5, grayAfter: 0.55 },
  ],
  [
    { img: P("naftalibennett"), name: "נפתלי בנט", ring: VIOLET, x: 640, y: 280, size: 250, enter: 0.05, from: "top", fall: true },
    { img: P("yairlapid"), name: "יאיר לפיד", ring: VIOLET, x: 1000, y: 330, size: 180, enter: 0.52, from: "right", tilt: 6 },
    { img: P("gadi_eisenkot"), name: "גדי איזנקוט", ring: TEAL, x: 240, y: 330, size: 180, enter: 0.62, from: "left", tilt: -6 },
  ],
  [
    { img: P("isaac_herzog"), name: "יצחק הרצוג, הנשיא", ring: INK, x: 420, y: 280, size: 190, enter: 0.08, exit: 0.5, from: "left", tilt: -5 },
    { img: P("gadi_eisenkot"), name: "גדי איזנקוט", ring: TEAL, x: 860, y: 280, size: 190, enter: 0.16, exit: 0.5, from: "right", tilt: 5 },
  ],
];

function cutStyle(c: Cut, p: number, t: number, i: number): React.CSSProperties {
  const q = backOut(clamp((p - c.enter) / 0.14));
  const gone = c.exit != null ? easeInOut(clamp((p - c.exit) / 0.12)) : 0;
  const off = (1 - easeOut(clamp((p - c.enter) / 0.14))) * 160;
  let dx = c.from === "left" ? -off : c.from === "right" ? off : 0;
  let dy = c.from === "top" ? -off : c.from === "bottom" ? off : 0;
  let rot = (c.tilt ?? 0) * q;
  let gray = 0;
  const fp = c.fall ? easeInOut(clamp((p - 0.4) / 0.42)) : 0;
  if (c.fall) {
    dx -= fp * 330;
    dy += fp * 210;
    rot -= fp * 24;
    gray = fp;
  }
  if (c.grayAfter != null) gray = easeInOut(clamp((p - c.grayAfter) / 0.2));
  const float = Math.sin(t * 1.5 + i * 2.1) * 5 * q;
  return {
    position: "absolute",
    left: c.x - c.size / 2,
    top: c.y - c.size / 2,
    width: c.size,
    textAlign: "center",
    opacity: Math.max(0, Math.min(q * 1.2, 1) - gone - gray * 0.35),
    transform: `translate(${dx}px, ${dy + float + gone * 120}px) rotate(${rot}deg) scale(${Math.max(q, 0.001)})`,
    filter: `grayscale(${gray}) drop-shadow(0 14px 24px rgba(28,24,50,.25))`,
  };
}

export default function RecapVideo() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0);
  const [scale, setScale] = useState(1);
  const [d, setD] = useState<number[]>(DEFAULT_D);
  const { scenes, duration } = timeline(d);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PAPER);
    scene.fog = new THREE.Fog(PAPER, 26, 46);
    const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 100);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    sun.position.set(6, 14, 8);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xdcd4ff, 0.7);
    fill.position.set(-8, 6, -4);
    scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 64),
      new THREE.MeshStandardMaterial({ color: 0xf1ead9, roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.46;
    scene.add(floor);

    const seats = buildSeats();
    const geo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
    const cubes = seats.map((s) => {
      const g = GROUPS.find((x) => x.key === s.group)!;
      const mat = new THREE.MeshStandardMaterial({
        color: g.color,
        roughness: 0.38,
        metalness: 0.08,
        transparent: true,
      });
      const m = new THREE.Mesh(geo, mat);
      scene.add(m);
      return { m, mat, s };
    });

    const redWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 5.2, 7.5),
      new THREE.MeshStandardMaterial({ color: 0xd63352, transparent: true, opacity: 0 }),
    );
    scene.add(redWall);

    const q0 = new URLSearchParams(location.search);
    const dq = q0.get("d")?.split(",").map(Number);
    const dd = dq && dq.length === DEFAULT_D.length && dq.every((x) => x > 0) ? dq : DEFAULT_D;
    setD(dd);
    const tl = timeline(dd);

    const seatPos = (c: (typeof cubes)[number], si: number, p: number, idx: number): void => {
      const { s, m, mat } = c;
      let pos = s.home;
      let op = 1;
      let sc = 1;
      let rot = 0;

      if (si === 0) {
        const pp = easeOut(p * 2.4 - idx * 0.004);
        pos = [s.home[0], lerp(14, 0, pp), s.home[2]];
        op = pp;
      } else if (si === 1) {
        const inLikud = s.group === "netanyahu" && s.gi < 27;
        const inYashar = s.group === "yashar";
        if (inLikud || inYashar) {
          const approach = easeInOut(clamp(p / 0.4));
          const recoil = easeOut(clamp((p - 0.52) / 0.3));
          const dir = inLikud ? -1 : 1;
          const cx = lerp(lerp(dir * 7.5, dir * 2.2, approach), dir * 9.5, recoil);
          const g = grid(s.gi, 0, -9);
          pos = [g[0] + cx, g[1], g[2]];
          rot = recoil * dir * 0.5;
        } else {
          op = 0.1;
        }
      } else if (si === 2 || si === 3) {
        const in48 = ["yashar", "byachad", "dem", "yb"].includes(s.group);
        const order =
          s.group === "yashar" ? s.gi : s.group === "byachad" ? 21 + s.gi : s.group === "dem" ? 33 + s.gi : 41 + s.gi;
        if (in48) {
          if (si === 2) {
            const pp = easeOut(clamp(p * 2.6 - order * 0.018));
            const wp = wall(order);
            pos = [lerp(s.home[0] * 1.6, wp[0], pp), lerp(10, wp[1], pp), lerp(s.home[2], wp[2], pp)];
            op = Math.max(pp, 0.001);
          } else {
            const wp = wall(order);
            pos = [wp[0] + 2.2, wp[1], wp[2]];
          }
        } else if (si === 3 && s.group === "joint") {
          const approach = easeInOut(clamp(p / 0.38));
          const back = easeOut(clamp((p - 0.6) / 0.35));
          const g = grid(s.gi, 0, -8.5);
          pos = [g[0] + lerp(lerp(-11, -5.6, approach), -12, back), g[1], g[2]];
          op = 1 - back * 0.55;
        } else {
          op = 0.08;
        }
      } else if (si === 4) {
        if (s.group === "byachad") {
          const isBennett = s.gi === 0;
          const rebel = s.gi >= 1 && s.gi <= 6;
          const gather = easeInOut(clamp(p / 0.3));
          const split = easeOut(clamp((p - 0.42) / 0.4));
          const g0 = grid(s.gi, 0, -7.5);
          let target = g0;
          if (isBennett) target = [g0[0] - 7.5 * split, g0[1] + 0.6 * split, g0[2] + 2 * split];
          else if (rebel) target = [g0[0] + 6.5 * split, g0[1], g0[2] - 1.5 * split];
          const wp = wall(21 + s.gi);
          pos = [lerp(wp[0] + 2.2, target[0], gather), lerp(wp[1], target[1], gather), lerp(wp[2], target[2], gather)];
          sc = isBennett ? 1.3 : 1;
          rot = isBennett ? split * 0.9 : 0;
        } else if (s.group === "yashar") {
          pos = grid(s.gi, 8.2, -10);
          op = 0.55;
        } else {
          op = 0.06;
        }
      } else {
        const back = easeInOut(clamp(p * 1.6));
        pos = [s.home[0], lerp(2, 0, back), s.home[2]];
        op = lerp(0.9, 0.3, clamp((p - 0.45) / 0.4)) * back + (1 - back) * 0.06;
      }

      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(0, rot, rot * 0.4);
      m.scale.setScalar(sc);
      mat.opacity = op;
      m.visible = op > 0.002;
    };

    const draw = (time: number) => {
      let si = 0;
      let p = 0;
      for (let i = 0; i < tl.scenes.length; i++) {
        const [a, b] = tl.scenes[i];
        if (time >= a || i === 0) {
          si = i;
          p = clamp((time - a) / (b - a));
        }
      }
      cubes.forEach((c, idx) => seatPos(c, si, p, idx));

      redWall.visible = si === 3;
      if (si === 3) {
        const rise = easeOut(clamp((p - 0.3) / 0.25));
        redWall.position.set(-3.8, lerp(-3, 2.2, rise), -8.5);
        (redWall.material as THREE.MeshStandardMaterial).opacity = rise * 0.55;
      }

      const cam: Record<number, () => void> = {
        0: () => {
          const a = lerp(-0.5, 0.35, easeInOut(p));
          camera.position.set(Math.sin(a) * 19, lerp(13, 8.5, easeInOut(p)), lerp(13, 11, p));
          camera.lookAt(0, 0.5, -9);
        },
        1: () => {
          camera.position.set(lerp(-2, 2, p), 5.5, 6.5);
          camera.lookAt(0, 1.5, -9);
        },
        2: () => {
          camera.position.set(lerp(6, -3, easeInOut(p)), lerp(4, 5.5, p), lerp(4, 2.5, p));
          camera.lookAt(0, 3, -8);
        },
        3: () => {
          camera.position.set(lerp(-9, -6, easeInOut(p)), 5, lerp(3, 1, p));
          camera.lookAt(-2, 2, -8.5);
        },
        4: () => {
          camera.position.set(lerp(1, 0, p), lerp(4.5, 3.6, easeInOut(p)), lerp(3.5, 0.5, easeInOut(p)));
          camera.lookAt(0, 1.6, -7.5);
        },
        5: () => {
          camera.position.set(0, lerp(6, 15, easeInOut(p)), lerp(10, 16, easeInOut(p)));
          camera.lookAt(0, 0, -9);
        },
      };
      cam[si]();
      renderer.render(scene, camera);
    };

    const w = window as unknown as { __seek: (s: number) => void; __duration: number };
    w.__seek = (s: number) => {
      setT(s);
      draw(s);
    };
    w.__duration = tl.duration;

    const fit = () => setScale(Math.min(innerWidth / W, innerHeight / H));
    fit();
    addEventListener("resize", fit);
    draw(0);

    let raf = 0;
    if (!q0.has("render")) {
      const t0 = performance.now();
      const loop = () => {
        const s = ((performance.now() - t0) / 1000) % tl.duration;
        setT(s);
        draw(s);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const cap = CAPTIONS[si];
  const endCard = si === 5 && p > 0.55;
  const capO = Math.min(easeOut(p / 0.12), si === scenes.length - 1 ? 1 : 1 - easeInOut((p - 0.92) / 0.08));

  // Circle wipe around each scene boundary: covers just before, reveals after.
  let wipe: { color: string; r: number; cx: number; cy: number } | null = null;
  for (let i = 1; i < scenes.length; i++) {
    const b = scenes[i][0];
    const span = 0.62;
    if (t > b - span && t < b + span) {
      const u = (t - (b - span)) / (2 * span);
      const r = u < 0.5 ? easeInOut(u / 0.5) : 1 - easeInOut((u - 0.5) / 0.5);
      const [cx, cy] = WIPE_AT[i % WIPE_AT.length];
      wipe = { color: WIPE_COLORS[i % WIPE_COLORS.length], r: r * 155, cx, cy };
      break;
    }
  }

  return (
    <div style={{ width: "100vw", height: "100vh", overflow: "hidden", background: PAPER, display: "grid", placeItems: "center" }}>
      <div style={{ width: W, height: H, transform: `scale(${scale})`, position: "relative", overflow: "hidden", background: PAPER }} dir="rtl">
        <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />

        {/* photo cutouts of the protagonists */}
        <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
          {CUTS[si].map((c, i) => (
            <div key={si + c.img + i} style={cutStyle(c, p, t, i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={c.img}
                alt={c.name}
                width={c.size}
                height={c.size}
                style={{
                  width: c.size,
                  height: c.size,
                  borderRadius: "50%",
                  border: `6px solid ${c.ring}`,
                  boxShadow: "0 0 0 6px #ffffff",
                  objectFit: "cover",
                }}
              />
              <div
                style={{
                  display: "inline-block",
                  marginTop: 8,
                  background: "#ffffff",
                  border: `2px solid ${c.ring}`,
                  color: INK,
                  borderRadius: 999,
                  padding: "2px 14px",
                  fontWeight: 900,
                  fontSize: 19,
                  whiteSpace: "nowrap",
                }}
              >
                {c.name}
              </div>
            </div>
          ))}
        </div>

        {/* day progress rail */}
        <div style={{ position: "absolute", top: 26, right: 40, left: 40, display: "flex", gap: 10, alignItems: "center", direction: "rtl" }}>
          <span style={{ fontFamily: "var(--font-display)", fontSize: 26, color: INK }}>
            בחירות<span style={{ color: BRAND }}>26</span>
          </span>
          <div style={{ flex: 1, display: "flex", gap: 8 }}>
            {DAYS.map((day, i) => {
              const active = SCENE_DAY[si] === i;
              const passed = SCENE_DAY[si] > i;
              return (
                <div key={day} style={{ flex: 1, textAlign: "center" }}>
                  <div style={{ height: 6, borderRadius: 3, background: active ? CORAL : passed ? BRAND : "rgba(28,24,50,.12)" }} />
                  <div style={{ marginTop: 6, fontSize: 17, fontWeight: 800, color: active ? CORAL : passed ? INK : "#8d88a3" }}>{day}</div>
                </div>
              );
            })}
          </div>
          <span style={{ display: "flex", alignItems: "center", gap: 7, color: CORAL, fontWeight: 800, fontSize: 17 }}>
            <span style={{ width: 10, height: 10, borderRadius: 99, background: CORAL }} />
            שידור חי
          </span>
        </div>

        {/* caption */}
        {!endCard && (
          <div style={{ position: "absolute", right: 48, bottom: 40, left: 48, opacity: capO, transform: `translateY(${(1 - capO) * 24}px)` }}>
            <div style={{ display: "inline-block", background: INK, color: SUN, borderRadius: 999, padding: "4px 16px", fontWeight: 900, fontSize: 21 }}>{cap.date}</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 54, lineHeight: 1.12, color: INK, marginTop: 10, textShadow: "0 2px 18px rgba(250,246,238,.9)" }}>{cap.title}</div>
            <div style={{ fontSize: 25, color: SOFT, marginTop: 6, fontWeight: 600, maxWidth: 900 }}>{cap.sub}</div>
          </div>
        )}

        {/* end card */}
        {endCard && (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>
            <div style={{ opacity: easeOut((p - 0.55) / 0.2) }}>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 150, color: INK, lineHeight: 1 }}>6.12</div>
              <div style={{ fontSize: 30, color: SOFT, fontWeight: 700, marginTop: 10 }}>קו הסיום של המנדט · ארכה אפשרית עד 20.12</div>
              <div style={{ marginTop: 26, display: "inline-block", background: BRAND, color: "#fff", borderRadius: 999, padding: "12px 34px", fontWeight: 900, fontSize: 30, direction: "ltr" }}>
                elections.gtmascode.dev
              </div>
              <div style={{ fontSize: 23, color: SOFT, marginTop: 12, fontWeight: 700 }}>כל ציוץ וכל כותרת · מתעדכן כל 20 דקות · RSS</div>
            </div>
          </div>
        )}

        {/* circle-wipe scene transition */}
        {wipe && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: wipe.color,
              clipPath: `circle(${wipe.r}% at ${wipe.cx}% ${wipe.cy}%)`,
            }}
          />
        )}
      </div>
    </div>
  );
}
