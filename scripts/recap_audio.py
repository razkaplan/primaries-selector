"""Music bed + sound design for /video/recap (the coalition paper-cut reel).
Synthesizes a driving news-reel bed with risers into every scene boundary,
paper-rip noise on the torn-sheet transitions, thuds under the stamps and
whooshes under the sticker pop-ins. Timings mirror RecapVideo.tsx.

  uv run --with numpy python3 scripts/recap_audio.py "9.6,11.6,9.7,7.5,12.0,13.2" media/narration/recap/bed.wav
"""
import sys
import wave

import numpy as np

SR = 48000
LEAD_IN, GAP, TAIL = 0.5, 0.45, 1.0
BPM = 104
BEAT = 60 / BPM

durs = [float(x) for x in sys.argv[1].split(",")]
out_path = sys.argv[2]

starts, t0 = [], LEAD_IN
for x in durs:
    starts.append(t0)
    t0 += x + GAP
DUR = t0 + TAIL
N = int(SR * DUR)
L = np.zeros(N + SR * 4)
R = np.zeros(N + SR * 4)
rng = np.random.default_rng(26)


def put(sig, t, amp=1.0, pan=0.0):
    i = int(t * SR)
    if i < 0:
        sig = sig[-i:]
        i = 0
    n = min(len(sig), len(L) - i)
    L[i:i + n] += sig[:n] * amp * np.sqrt((1 - pan) / 2)
    R[i:i + n] += sig[:n] * amp * np.sqrt((1 + pan) / 2)


def filt(x, lo=None, hi=None, order=4):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-9
    if hi:
        X *= 1 / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        X *= 1 / np.sqrt(1 + (lo / f) ** (2 * order))
    return np.fft.irfft(X, len(x))


def note(m):
    return 440 * 2 ** ((m - 69) / 12)


def tarr(d):
    return np.arange(int(d * SR)) / SR


def kick(d=0.3):
    t = tarr(d)
    p = 48 * (1 + 2.4 * np.exp(-t * 40))
    return np.sin(2 * np.pi * np.cumsum(p) / SR) * np.exp(-t * 12)


def bass(m, d):
    t = tarr(d)
    f = note(m)
    s = np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + np.sin(2 * np.pi * f * t) * 0.6
    s = filt(s, hi=300, order=2)
    env = np.minimum(1, t * 200) * np.exp(-t * 2.2)
    return s * env


def stab(ms, d=0.22):
    t = tarr(d)
    s = np.zeros(len(t))
    for m in ms:
        f = note(m)
        s += np.sign(np.sin(2 * np.pi * f * t)) / len(ms)
    s = filt(s, hi=2800, order=2)
    return s * np.exp(-t * 16) * np.minimum(1, t * 400)


def tick(f=3600, d=0.045):
    t = tarr(d)
    return (np.sin(2 * np.pi * f * t) * 0.4 + rng.standard_normal(len(t)) * 0.5) * np.exp(-t * 170)


def thud(f=55, d=0.65):
    t = tarr(d)
    p = f * (1 + 1.5 * np.exp(-t * 28))
    body = np.sin(2 * np.pi * np.cumsum(p) / SR) * np.exp(-t * 8)
    click = filt(rng.standard_normal(len(t)), 800, 4000, 2) * np.exp(-t * 90) * 0.5
    return body + click


def rip(d=0.5):
    t = tarr(d)
    x = filt(rng.standard_normal(len(t)), 900, 9000, 2)
    crackle = (rng.random(len(t)) < np.linspace(0.004, 0.02, len(t))).astype(float)
    x = x * (0.6 + 2.5 * np.convolve(crackle, np.exp(-np.arange(300) / 60), "same"))
    env = np.sin(np.linspace(0.1, np.pi, len(t))) ** 0.7
    return x * env / (np.abs(x).max() + 1e-9)


def whoosh(d=0.55, rise=True):
    n = int(d * SR)
    x = filt(rng.standard_normal(n), 400, 6000, 2)
    env = np.sin(np.linspace(0, np.pi, n)) ** (3 if rise else 1.5)
    return x * env / (np.abs(x).max() + 1e-9)


def riser(d=1.2):
    t = tarr(d)
    f = 160 * (1500 / 160) ** (t / d)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.35
    noise = filt(rng.standard_normal(len(t)), 1200, 9000, 2) * 0.6
    env = (t / d) ** 2.2
    return (tone + noise) * env


# ---- groove: kicks, ticks, bass, stabs --------------------------------------
# A harmonic-minor pulse: scene roots walk down as the drama tightens.
ROOTS = [45, 45, 43, 41, 40, 45]  # A2 A2 G2 F2 E2 A2
for si, (s0, d) in enumerate(zip(starts, durs)):
    root = ROOTS[si]
    end = s0 + d + (GAP if si < len(durs) - 1 else 0)
    half_time = si in (0, 5)
    b = s0
    k = 0
    while b < end - 0.1:
        if not half_time or k % 2 == 0:
            put(kick(), b, 0.75)
        put(tick(), b + BEAT / 2, 0.16, pan=0.3 if k % 2 else -0.3)
        if not half_time:
            put(tick(2600), b + BEAT / 4, 0.07, pan=-0.2)
            put(tick(2600), b + 3 * BEAT / 4, 0.07, pan=0.2)
        if k % 4 == 0:
            put(bass(root - 12, BEAT * 2), b, 0.5)
            put(stab([root + 12, root + 15, root + 19], 0.2), b, 0.22, pan=0.15)
        if k % 4 == 2:
            put(bass(root - 12, BEAT), b, 0.4)
        b += BEAT
        k += 1

# ---- transitions: riser into each boundary, rip + thud at it ----------------
for si in range(1, len(starts)):
    b = starts[si]
    put(riser(1.2), b - 1.25, 0.5)
    put(rip(0.5), b - 0.42, 0.75)
    put(thud(50), b, 0.85)

# ---- scene hits -------------------------------------------------------------
def hit(si, p, kind, amp=0.8):
    t = starts[si] + p * durs[si]
    if kind == "thud":
        put(thud(58), t, amp)
    elif kind == "whoosh":
        put(whoosh(), t - 0.3, amp)
    elif kind == "rip":
        put(rip(0.4), t, amp)

HITS = [
    (0, 0.08, "whoosh", 0.6), (0, 0.38, "rip", 0.8), (0, 0.6, "thud", 0.7), (0, 0.78, "whoosh", 0.5),
    (1, 0.06, "whoosh", 0.6), (1, 0.14, "whoosh", 0.6), (1, 0.3, "whoosh", 0.45), (1, 0.66, "thud", 0.95),
    (2, 0.06, "whoosh", 0.6), (2, 0.34, "thud", 0.95), (2, 0.46, "whoosh", 0.4), (2, 0.52, "whoosh", 0.4),
    (2, 0.58, "whoosh", 0.4), (2, 0.64, "whoosh", 0.4), (2, 0.74, "thud", 0.7),
    (3, 0.08, "whoosh", 0.6), (3, 0.36, "rip", 0.9), (3, 0.62, "thud", 0.8),
    (4, 0.05, "thud", 1.0), (4, 0.14, "whoosh", 0.6), (4, 0.42, "rip", 0.7), (4, 0.52, "whoosh", 0.5),
    (4, 0.58, "whoosh", 0.4), (4, 0.72, "whoosh", 0.5),
    (5, 0.06, "thud", 0.7), (5, 0.26, "whoosh", 0.5), (5, 0.36, "whoosh", 0.45), (5, 0.52, "thud", 0.75),
]
for h in HITS:
    hit(*h)

# ---- outro: ticking clock under the deadline scene --------------------------
s5 = starts[5]
tk = s5 + 0.4
while tk < s5 + durs[5] * 0.5:
    put(tick(1900, 0.06), tk, 0.3)
    tk += 1.0

# ---- master -----------------------------------------------------------------
mix = np.stack([L[:N], R[:N]])
# gentle highpass to keep rumble off the voice, soft clip, fades
mix = np.stack([filt(mix[0], lo=38, order=2), filt(mix[1], lo=38, order=2)])
mix = np.tanh(mix * 1.15) * 0.82
fade = int(0.4 * SR)
mix[:, :fade] *= np.linspace(0, 1, fade)
fade_out = int(1.4 * SR)
mix[:, -fade_out:] *= np.linspace(1, 0, fade_out)

pcm = (np.clip(mix.T, -1, 1) * 32767).astype(np.int16)
with wave.open(out_path, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"{out_path}: {DUR:.2f}s, scene starts {[round(s,2) for s in starts]}")
