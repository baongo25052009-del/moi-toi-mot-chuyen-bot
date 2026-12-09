"""Synthesizes the engine's royalty-free sound library: public/sfx/*.wav, public/music/*.wav, public/ambience/*.wav.

Everything is generated procedurally with numpy, so the engine has no third-party audio licensing.
Drop your own files with the same names into public/sfx, public/music or public/ambience to override any of them
(the build measures how loud each file is and sets the mix from that, so a louder or quieter replacement still sits right).
usage: python scripts/gen_audio_assets.py
"""
import os
import wave
import numpy as np
from scipy.signal import lfilter

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SFX_DIR = os.path.join(ROOT, "public", "sfx")
MUS_DIR = os.path.join(ROOT, "public", "music")
AMB_DIR = os.path.join(ROOT, "public", "ambience")
VERSION = "4"  # bump when the library changes; scripts/make.ts regenerates when public/.audio-version differs
rng = np.random.default_rng(42)


def t_(d):
    return np.arange(int(SR * d)) / SR


def env(n, a=0.005, d=0.2, curve=4.0):
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dec = np.exp(-np.maximum(t - a, 0) * curve / max(d, 1e-4))
    return att * dec


def noise(d):
    return rng.uniform(-1, 1, int(SR * d))


def lp(x, cutoff):
    """one-pole low-pass; cutoff may be an array (applied block-wise)"""
    cutoff = np.broadcast_to(np.asarray(cutoff, dtype=float), x.shape)
    y = np.empty_like(x)
    zi = np.zeros(1)
    B = 256
    for i in range(0, len(x), B):
        a = np.exp(-2 * np.pi * cutoff[i] / SR)
        y[i:i + B], zi = lfilter([1 - a], [1, -a], x[i:i + B], zi=zi * 1.0)
    return y


def lp_fast(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    return lfilter([1 - a], [1, -a], x)


def hp(x, cutoff):
    return x - lp_fast(x, cutoff)


def sweep(f0, f1, d, shape="sin"):
    t = t_(d)
    f = f0 * (f1 / f0) ** (t / d) if f0 > 0 and f1 > 0 else np.linspace(f0, f1, len(t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) if shape == "sin" else np.sign(np.sin(ph)) * 0.6


def tone(f, d, kind="sin"):
    t = t_(d)
    if kind == "sin":
        return np.sin(2 * np.pi * f * t)
    if kind == "tri":
        return 2 * np.abs(2 * ((f * t) % 1) - 1) - 1
    if kind == "saw":
        return 2 * ((f * t) % 1) - 1
    if kind == "sq":
        return np.sign(np.sin(2 * np.pi * f * t))


def bell(f, d, bright=1.0):
    t = t_(d)
    mod = np.sin(2 * np.pi * f * 3.5 * t) * bright * 2.0 * np.exp(-t * 6)
    return np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 3.0)


def pad(x, d):
    n = int(SR * d)
    return np.pad(x, (0, max(0, n - len(x))))[:n]


def mix(*xs):
    n = max(len(x) for x in xs)
    out = np.zeros(n)
    for x in xs:
        out[: len(x)] += x
    return out


def at(x, delay):
    return np.concatenate([np.zeros(int(SR * delay)), x])


def norm(x, peak=0.89):
    m = np.max(np.abs(x)) or 1
    return x / m * peak


def fade(x, fi=0.003, fo=0.05):
    n = len(x)
    a = np.ones(n)
    i = min(n // 4, int(SR * fi))
    o = min(n // 3, int(SR * fo))
    if i:
        a[:i] = np.linspace(0, 1, i)
    if o:
        a[-o:] *= np.linspace(1, 0, o)
    return x * a


def save(path, x, stereo=False):
    x = np.clip(x, -1, 1)
    data = (x * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2 if stereo else 1)
        w.setsampwidth(2)
        w.setframerate(SR)
        if stereo:
            data = data.reshape(-1)
        w.writeframes(data.tobytes())


def stereo(l, r):
    n = min(len(l), len(r))
    return np.stack([l[:n], r[:n]], axis=1)


def pan(x, p):
    """mono -> stereo, p from -1 (left) to 1 (right), constant power"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def place(bed, x, at_s, p=0.0, gain=1.0):
    """drops a mono sound into a stereo bed at a time and a position"""
    i = int(SR * at_s)
    j = min(len(bed), i + len(x))
    if j > i:
        bed[i:j] += pan(x[: j - i] * gain, p)


def loopable(x, xf=1.5):
    """folds the last xf seconds into the first, so the file repeats with no dip and no click"""
    k = int(SR * xf)
    n = len(x) - k
    w = np.linspace(0, 1, k)
    if x.ndim == 2:
        w = w[:, None]
    out = x[:n].copy()
    out[:k] = out[:k] * np.sqrt(w) + x[n:n + k] * np.sqrt(1 - w)
    return out


def level(x, rms, peak=0.9):
    """sets the average level, then keeps the peaks legal"""
    r = np.sqrt(np.mean(x ** 2)) or 1
    y = x * (rms / r)
    m = np.max(np.abs(y))
    return y * (peak / m) if m > peak else y


def widen(x, amount=0.45):
    """mono loop -> stereo: a delayed copy without its bass goes to the sides. Summed back to mono it cancels, so nothing is lost on a phone speaker."""
    side = hp(np.roll(x, int(SR * 0.013)), 350) * amount
    return stereo(x + side, x - side)


# ------------------------------------------------------------------ SFX
def whoosh(d=0.55, up=True):
    n = noise(d)
    t = t_(d)
    shape = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    cut = 300 + 3500 * (t / d if up else 1 - t / d)
    return lp_fast(n, 1800) * 0 + lp(n, cut) * shape * 1.5


def tweet(base):
    """a few quick rising chirps"""
    x = np.zeros(1)
    for i in range(int(rng.integers(2, 5))):
        f = base * rng.uniform(0.9, 1.2)
        c = sweep(f, f * rng.uniform(1.15, 1.5), 0.07) * env(int(SR * 0.07), 0.01, 0.05, 3)
        x = mix(x, at(c, i * rng.uniform(0.09, 0.13)))
    return x


def build_sfx():
    S = {}
    S["whoosh"] = whoosh(0.6)
    S["swoosh"] = whoosh(0.32)
    S["pop"] = mix(sweep(900, 250, 0.09) * env(int(SR * 0.09), 0.001, 0.05), lp_fast(noise(0.03), 4000) * env(int(SR * 0.03), 0.001, 0.01) * 0.4)
    S["click"] = lp_fast(noise(0.02), 6000) * env(int(SR * 0.02), 0.0005, 0.004)
    S["ding"] = bell(1318, 1.2, 0.6)
    S["sparkle"] = mix(*[at(bell(f, 0.7, 0.4) * 0.6, i * 0.06) for i, f in enumerate([2093, 2637, 3136, 4186, 3520])], hp(noise(0.8), 6000) * env(int(SR * 0.8), 0.05, 0.6) * 0.15)
    S["chime"] = mix(*[at(bell(f, 1.5, 0.3), i * 0.09) for i, f in enumerate([1046, 1318, 1568, 2093])])
    S["impact"] = mix(sweep(120, 40, 0.5) * env(int(SR * 0.5), 0.001, 0.3) * 1.2, lp_fast(noise(0.25), 1500) * env(int(SR * 0.25), 0.001, 0.08))
    S["thud"] = mix(sweep(90, 45, 0.35) * env(int(SR * 0.35), 0.001, 0.15), lp_fast(noise(0.1), 600) * env(int(SR * 0.1), 0.001, 0.03) * 0.8)
    S["boom"] = mix(sweep(70, 25, 2.0) * env(int(SR * 2.0), 0.002, 1.2) * 1.3, lp(noise(2.0), np.linspace(2500, 120, int(SR * 2.0))) * env(int(SR * 2.0), 0.002, 1.0))
    S["crash"] = mix(hp(noise(1.2), 1500) * env(int(SR * 1.2), 0.001, 0.5), S["thud"] * 0.8, *[at(bell(f, 0.4, 2) * 0.25, rng.uniform(0, 0.25)) for f in rng.uniform(2000, 6000, 8)])
    S["glass"] = mix(*[at(bell(f, 0.5, 3) * 0.35, rng.uniform(0, 0.35)) for f in rng.uniform(2500, 7500, 16)], hp(noise(0.6), 3000) * env(int(SR * 0.6), 0.001, 0.2) * 0.5)
    S["cash"] = mix(lp_fast(noise(0.15), 3000) * env(int(SR * 0.15), 0.001, 0.05), at(bell(2637, 1.0, 0.8), 0.08), at(bell(3520, 1.0, 0.8), 0.12))
    S["coins"] = mix(*[at(bell(f, 0.3, 1.5) * 0.4, i * 0.05 + rng.uniform(0, 0.03)) for i, f in enumerate(rng.uniform(3000, 6000, 10))])
    S["tick"] = mix(lp_fast(noise(0.015), 5000) * env(int(SR * 0.015), 0.0005, 0.004), at(lp_fast(noise(0.015), 3000) * env(int(SR * 0.015), 0.0005, 0.004) * 0.7, 0.5))
    S["clock"] = mix(*[at(S["tick"] * 0.8, i * 1.0) for i in range(3)])
    beat = sweep(70, 45, 0.15) * env(int(SR * 0.15), 0.002, 0.07)
    S["heartbeat"] = mix(beat, at(beat * 0.7, 0.22), at(beat, 0.9), at(beat * 0.7, 1.12))
    S["rumble"] = lp(noise(2.5), 120) * np.sin(np.pi * t_(2.5) / 2.5) * 6
    S["splash"] = mix(lp(noise(0.9), np.linspace(6000, 600, int(SR * 0.9))) * env(int(SR * 0.9), 0.002, 0.4), sweep(400, 150, 0.2) * env(int(SR * 0.2), 0.001, 0.1) * 0.5)
    S["water"] = mix(*[at(sweep(rng.uniform(500, 900), rng.uniform(1200, 2000), 0.06) * env(int(SR * 0.06), 0.002, 0.03) * 0.5, rng.uniform(0, 1.2)) for _ in range(14)])
    S["wind"] = lp(noise(3.0), 400 + 300 * np.sin(t_(3.0) * 2)) * np.sin(np.pi * t_(3.0) / 3.0) * 3
    rain = hp(noise(3.0), 2500) * 0.25
    for _ in range(60):
        rain = mix(rain, at(lp_fast(noise(0.01), 4000) * env(int(SR * 0.01), 0.0005, 0.003) * 0.5, rng.uniform(0, 2.9)))
    S["rain"] = rain * np.minimum(1, np.minimum(t_(len(rain) / SR) / 0.4, 1))
    S["thunder"] = mix(lp(noise(3.0), np.linspace(3000, 150, int(SR * 3.0))) * env(int(SR * 3.0), 0.01, 1.8) * 1.4, S["boom"] * 0.5)
    S["slide"] = sweep(300, 1200, 0.4, "sq") * env(int(SR * 0.4), 0.02, 0.4, 2) * 0.3
    t = t_(0.5)
    S["boing"] = np.sin(2 * np.pi * np.cumsum(180 + 120 * np.sin(2 * np.pi * 12 * t) * np.exp(-t * 4)) / SR) * env(len(t), 0.002, 0.45, 3)
    S["scratch"] = lp(noise(0.5), 300 + 2500 * np.abs(np.sin(2 * np.pi * 4 * t))) * env(len(t), 0.01, 0.5, 2) * 2
    S["type"] = mix(*[at(S["click"] * 0.8, i * 0.09 + rng.uniform(0, 0.03)) for i in range(10)])
    S["alarm"] = mix(*[at(tone(880, 0.25, "sq") * 0.25 * env(int(SR * 0.25), 0.005, 0.25, 1), i * 0.35) for i in range(4)])
    S["buzz"] = lp_fast(tone(110, 0.6, "saw"), 1800) * env(int(SR * 0.6), 0.01, 0.6, 1) * 0.6
    S["beep"] = tone(1000, 0.15) * env(int(SR * 0.15), 0.003, 0.15, 1) * 0.5
    S["bell"] = bell(880, 2.5, 1.0)
    S["gasp"] = lp(noise(0.45), np.linspace(1200, 3500, int(SR * 0.45))) * env(int(SR * 0.45), 0.08, 0.35, 3) * 1.2
    laugh = np.zeros(1)
    for i in range(6):
        laugh = mix(laugh, at(lp_fast(tone(240 - i * 10, 0.12, "saw"), 1500) * env(int(SR * 0.12), 0.01, 0.1, 3) * 0.5, i * 0.16))
    S["laugh"] = laugh
    crowd = np.zeros(int(SR * 2.5))
    for _ in range(18):
        crowd = mix(crowd, at(laugh * rng.uniform(0.2, 0.5), rng.uniform(0, 1.6)))
    S["crowd"] = mix(crowd, lp(noise(2.5), 900) * 0.15)
    step = lp_fast(noise(0.06), 900) * env(int(SR * 0.06), 0.001, 0.02)
    S["footsteps"] = mix(*[at(step * (0.8 if i % 2 else 1), i * 0.32) for i in range(6)])
    S["door"] = mix(sweep(200, 140, 0.6, "sq") * 0.08 * env(int(SR * 0.6), 0.05, 0.6, 2), at(S["thud"], 0.55))
    k = mix(lp_fast(noise(0.05), 1200) * env(int(SR * 0.05), 0.001, 0.015), sweep(160, 100, 0.08) * env(int(SR * 0.08), 0.001, 0.03))
    S["knock"] = mix(k, at(k, 0.18), at(k, 0.36))
    S["paper"] = hp(noise(0.35), 2500) * env(int(SR * 0.35), 0.02, 0.3, 3) * 0.8
    S["stamp"] = mix(S["thud"], lp_fast(noise(0.05), 3000) * env(int(SR * 0.05), 0.001, 0.02) * 0.5)
    S["riser"] = mix(sweep(200, 1600, 2.0, "sq") * 0.08, lp(noise(2.0), np.linspace(400, 8000, int(SR * 2.0))) * 0.6) * np.linspace(0, 1, int(SR * 2.0)) ** 2
    S["drop"] = mix(sweep(600, 40, 0.8) * env(int(SR * 0.8), 0.002, 0.8, 2), S["impact"] * 0.8)
    S["suspense"] = mix(*[tone(f, 3.0, "saw") * 0.12 for f in [110, 116.5, 164.8]]) * np.sin(np.pi * t_(3.0) / 3.0)
    S["suspense"] = lp_fast(S["suspense"], 900)
    S["magic"] = mix(*[at(bell(f, 0.9, 0.5) * 0.5, i * 0.05) for i, f in enumerate([1046, 1318, 1568, 2093, 2637, 3136, 4186])], hp(noise(1.2), 5000) * env(int(SR * 1.2), 0.1, 1.0, 3) * 0.2)
    S["fail"] = mix(*[at(lp_fast(tone(f, 0.35, "saw"), 1500) * env(int(SR * 0.35), 0.01, 0.35, 2) * 0.4, i * 0.3) for i, f in enumerate([392, 370, 349, 330])])
    S["success"] = mix(*[at(bell(f, 0.8, 0.6) * 0.6, i * 0.1) for i, f in enumerate([523, 659, 784, 1046])])
    S["punch"] = mix(lp_fast(noise(0.12), 2000) * env(int(SR * 0.12), 0.001, 0.04) * 1.2, sweep(150, 50, 0.2) * env(int(SR * 0.2), 0.001, 0.08))
    S["zap"] = sweep(2500, 200, 0.3, "sq") * env(int(SR * 0.3), 0.001, 0.3, 3) * 0.4
    S["fire"] = lp(noise(2.5), 1200) * (0.5 + 0.5 * np.abs(np.sin(t_(2.5) * 9))) * np.sin(np.pi * t_(2.5) / 2.5) * 2
    S["engine"] = lp_fast(tone(45, 2.0, "saw") * (1 + 0.4 * np.sin(2 * np.pi * 12 * t_(2.0))), 500) * np.sin(np.pi * t_(2.0) / 2.0)
    S["horn"] = lp_fast(mix(tone(392, 0.6, "saw"), tone(494, 0.6, "saw")), 2500) * env(int(SR * 0.6), 0.02, 0.6, 1) * 0.4
    S["gunshot"] = mix(hp(noise(0.5), 400) * env(int(SR * 0.5), 0.0005, 0.12) * 1.3, sweep(200, 50, 0.3) * env(int(SR * 0.3), 0.001, 0.1))
    S["metal"] = mix(*[bell(f, 1.0, 2.5) * 0.4 for f in [523, 1307, 2210, 3301]], lp_fast(noise(0.05), 5000) * env(int(SR * 0.05), 0.0005, 0.01))
    S["creak"] = lp_fast(np.sign(np.sin(2 * np.pi * np.cumsum(60 + 40 * np.sin(2 * np.pi * 1.5 * t_(1.0))) / SR)) * (rng.uniform(0, 1, int(SR)) > 0.6), 1500) * np.sin(np.pi * t_(1.0)) * 0.6
    S["squeak"] = sweep(1800, 2600, 0.15) * env(int(SR * 0.15), 0.01, 0.15, 2) * 0.4
    # movement layer for the flying camera and the acting: short and soft, made to sit under the voice
    S["swish"] = hp(whoosh(0.24), 500) * 0.8
    t = t_(0.3)
    S["whip"] = mix(lp(noise(0.3), 500 + 5500 * np.sin(np.pi * t / 0.3) ** 2) * np.sin(np.pi * t / 0.3) ** 1.5, sweep(300, 900, 0.3) * 0.08 * np.sin(np.pi * t / 0.3))
    S["step"] = mix(lp_fast(noise(0.07), 700) * env(int(SR * 0.07), 0.001, 0.025), sweep(110, 70, 0.06) * env(int(SR * 0.06), 0.001, 0.03) * 0.5)
    t = t_(0.4)
    S["rustle"] = hp(lp(noise(0.4), 2500 + 2500 * np.abs(np.sin(2 * np.pi * 7 * t))), 1200) * env(len(t), 0.03, 0.35, 2.5)
    S["blip"] = sweep(1300, 1900, 0.06) * env(int(SR * 0.06), 0.002, 0.05, 3) * 0.5
    S["sub"] = mix(sweep(95, 32, 1.1) * env(int(SR * 1.1), 0.004, 0.7, 3), lp_fast(noise(0.08), 900) * env(int(SR * 0.08), 0.001, 0.03) * 0.5)
    t = t_(1.4)
    S["shimmer"] = mix(*[at(bell(f, 1.1, 0.3) * 0.3, i * 0.11) for i, f in enumerate([1568, 2093, 2637, 3136])], hp(noise(1.4), 6000) * np.sin(np.pi * t / 1.4) ** 2 * 0.12)
    S["birds"] = mix(*[at(tweet(rng.uniform(2600, 4200)) * 0.6, d) for d in (0.0, 0.55, 1.2)])
    # camera shutter + animal cues declared in src/catalog.ts SFX
    click1 = mix(
        hp(noise(0.035), 2600) * env(int(SR * 0.035), 0.0005, 0.012, 5.0),
        sweep(1900, 620, 0.025) * env(int(SR * 0.025), 0.0005, 0.010, 4.0) * 0.5,
    )
    click2 = mix(
        hp(noise(0.045), 1800) * env(int(SR * 0.045), 0.0005, 0.016, 4.5) * 0.85,
        sweep(1400, 460, 0.035) * env(int(SR * 0.035), 0.0005, 0.014, 4.0) * 0.45,
    )
    S["shutter"] = mix(click1, at(click2, 0.055))
    t_m = t_(0.48)
    f_m = 480 + 300 * np.sin(np.pi * (t_m / 0.48) ** 0.75) - 60 * (t_m / 0.48)
    ph_m = 2 * np.pi * np.cumsum(f_m) / SR
    S["meow"] = lp_fast(
        np.sin(ph_m) * 0.65 + np.sin(2 * ph_m) * 0.30 + np.sin(3 * ph_m) * 0.12,
        2200,
    ) * (np.maximum(0.0, np.sin(np.pi * t_m / 0.48)) ** 0.7)
    S["bark"] = mix(
        lp_fast(sweep(320, 140, 0.16, "saw") * 0.7 + sweep(640, 260, 0.16) * 0.35, 1600)
        * env(int(SR * 0.16), 0.006, 0.09, 3.5),
        hp(lp_fast(noise(0.11), 2200), 350) * env(int(SR * 0.11), 0.003, 0.05, 4.0) * 0.45,
    )
    os.makedirs(SFX_DIR, exist_ok=True)
    for name, x in S.items():
        save(os.path.join(SFX_DIR, f"{name}.wav"), fade(norm(x, 0.85)))
    return list(S)


# ------------------------------------------------------------------ AMBIENCE
AMB_LEN = 10.0  # seconds per loop
AMB_XF = 1.5


def air(lo, hi, depth=0.5, rate=0.11):
    """a slowly breathing band of noise, different in each ear"""
    d = AMB_LEN + AMB_XF
    t = t_(d)
    chans = []
    for ph in (0.0, 1.9):
        m = 0.5 + 0.5 * np.sin(2 * np.pi * rate * t + ph) * np.sin(2 * np.pi * rate * 0.37 * t + ph * 2)
        chans.append(hp(lp(noise(d), lo + (hi - lo) * m), 60) * (1 - depth + depth * m))
    return stereo(*chans)


def scatter(bed, make, count, gain, lo=0.3):
    """spreads `count` small sounds over the loop, each somewhere else in the stereo field"""
    for _ in range(count):
        place(bed, make(), rng.uniform(lo, AMB_LEN - 0.5), rng.uniform(-0.85, 0.85), gain * rng.uniform(0.5, 1.0))


def cricket():
    t = t_(rng.uniform(0.3, 0.6))
    return np.sin(2 * np.pi * rng.uniform(3900, 4700) * t) * (np.sin(2 * np.pi * 27 * t) > 0) * np.sin(np.pi * t / t[-1])


def far_boom():
    d = rng.uniform(1.0, 1.6)
    return lp_fast(sweep(70, 28, d) * env(int(SR * d), 0.02, d * 0.6, 3) + lp_fast(noise(d), 300) * env(int(SR * d), 0.03, d * 0.5, 3) * 0.6, 260)


def murmur():
    """a far-off voice with no words in it: a band of noise that opens and closes at speaking speed"""
    d = rng.uniform(0.8, 1.6)
    t = t_(d)
    syll = np.clip(np.sin(2 * np.pi * rng.uniform(3, 5) * t + rng.uniform(0, 6)), 0, 1) ** 2
    return lp_fast(hp(noise(d), 280), rng.uniform(700, 1300)) * syll * np.sin(np.pi * t / d)


def drip():
    return lp_fast(noise(0.012), 4200) * env(int(SR * 0.012), 0.0005, 0.004)


def far_step():
    """a footstep in a big hard room: the tap, then what the walls send back"""
    tap = lp_fast(noise(0.03), 1800) * env(int(SR * 0.03), 0.001, 0.012)
    return mix(tap, at(tap * 0.45, 0.09), at(tap * 0.25, 0.19), at(tap * 0.12, 0.31))


def build_ambience():
    """One stereo bed per kind of place. They play under every shot so a scene is never silent between words."""
    n = int(SR * (AMB_LEN + AMB_XF))
    d = AMB_LEN + AMB_XF
    t = t_(d)
    A = {}

    A["field"] = air(180, 620, 0.5)
    scatter(A["field"], lambda: tweet(rng.uniform(2500, 4300)), 5, 0.10)

    A["forest"] = air(260, 900, 0.45, 0.14)
    leaves = hp(noise(d), 2200) * (0.3 + 0.7 * np.abs(np.sin(2 * np.pi * 0.19 * t))) * 0.10
    A["forest"] += stereo(leaves, np.roll(leaves, int(SR * 0.7)))
    scatter(A["forest"], lambda: tweet(rng.uniform(2200, 5000)), 10, 0.11)

    A["desert"] = air(140, 460, 0.7, 0.07)
    sand = hp(noise(d), 3200) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.09 * t)) ** 2 * 0.07
    A["desert"] += stereo(sand, np.roll(sand, int(SR * 1.1)))

    A["town"] = stereo(lp_fast(noise(d), 150), lp_fast(noise(d), 150)) * 1.6 + air(200, 500, 0.3) * 0.5
    scatter(A["town"], murmur, 12, 0.30)
    scatter(A["town"], lambda: bell(rng.choice([523, 659, 784]), 1.2, 0.3), 2, 0.03)

    A["room"] = stereo(lp_fast(noise(d), 170), lp_fast(noise(d), 170)) * 1.4 + stereo(hp(noise(d), 5000), hp(noise(d), 5000)) * 0.012

    A["hall"] = stereo(lp_fast(noise(d), 220), lp_fast(noise(d), 220)) * 1.2 + air(300, 700, 0.3, 0.08) * 0.25
    scatter(A["hall"], far_step, 7, 0.22)
    scatter(A["hall"], murmur, 4, 0.10)

    A["night"] = air(110, 300, 0.3, 0.06) * 0.7
    scatter(A["night"], cricket, 19, 0.035)

    A["battlefield"] = air(150, 520, 0.55, 0.09)
    scatter(A["battlefield"], far_boom, 4, 1.1)

    swell = (0.5 + 0.5 * np.sin(2 * np.pi * t / 5.0 - 1.2)) ** 2  # two waves per loop, so the loop point lands between waves
    A["sea"] = stereo(lp(noise(d), 350 + 1500 * swell) * (0.25 + swell), lp(noise(d), 350 + 1500 * np.roll(swell, int(SR * 0.8))) * (0.25 + np.roll(swell, int(SR * 0.8))))

    A["rain"] = stereo(hp(noise(d), 2400), hp(noise(d), 2400)) * 0.22 + air(200, 500, 0.3) * 0.25
    scatter(A["rain"], drip, 190, 0.45, 0.0)

    os.makedirs(AMB_DIR, exist_ok=True)
    for name, x in A.items():
        save(os.path.join(AMB_DIR, f"{name}.wav"), level(loopable(x[:n], AMB_XF), 0.045, 0.8), stereo=True)
    return list(A)


# ------------------------------------------------------------------ MUSIC
NOTE = {n: i for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}


def hz(name, octave):
    return 440.0 * 2 ** ((NOTE[name] + (octave - 4) * 12 - 9) / 12)


def chord_freqs(root, quality, octave=3):
    iv = {"maj": [0, 4, 7, 11], "min": [0, 3, 7, 10], "sus": [0, 5, 7, 10], "dim": [0, 3, 6, 9]}[quality]
    base = NOTE[root] + (octave - 4) * 12 - 9
    return [440.0 * 2 ** ((base + i) / 12) for i in iv]


def ks_pluck(f, d, damp=0.996):
    n = int(SR * d)
    p = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, p)
    out = np.zeros(n + p)
    for k in range(0, n, p):
        out[k:k + p] = buf
        buf = damp * 0.5 * (buf + np.roll(buf, -1))
    return out[:n]


def soft_pad(freqs, d):
    t = t_(d)
    x = np.zeros(len(t))
    for f in freqs:
        for det in (-0.12, 0.0, 0.12):
            x += 2 * (((f * 2 ** (det / 12)) * t + rng.uniform()) % 1) - 1
    x = lp_fast(x / (len(freqs) * 3), 900)
    a = np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.6)
    return x * a


def kick():
    return sweep(110, 40, 0.3) * env(int(SR * 0.3), 0.001, 0.15)


def hat():
    return hp(noise(0.05), 7000) * env(int(SR * 0.05), 0.0005, 0.02) * 0.35


MOODS = {
    # bpm, progression, scale notes for plucks, drums
    "curious": (96, [("C", "maj"), ("A", "min"), ("F", "maj"), ("G", "sus")], ["C", "E", "G", "A", "D"], "light"),
    "warm": (84, [("F", "maj"), ("C", "maj"), ("D", "min"), ("A#", "maj")], ["F", "A", "C", "D", "G"], "none"),
    "mystery": (80, [("A", "min"), ("F", "maj"), ("D", "min"), ("E", "sus")], ["A", "C", "E", "B", "D"], "none"),
    "tense": (110, [("D", "min"), ("D", "min"), ("A#", "maj"), ("A", "sus")], ["D", "F", "A", "C#", "E"], "pulse"),
    "upbeat": (118, [("G", "maj"), ("E", "min"), ("C", "maj"), ("D", "maj")], ["G", "B", "D", "E", "A"], "full"),
    "sad": (72, [("A", "min"), ("F", "maj"), ("C", "maj"), ("G", "maj")], ["A", "C", "E", "G"], "none"),
}


def build_music():
    os.makedirs(MUS_DIR, exist_ok=True)
    for mood, (bpm, prog, scale, drums) in MOODS.items():
        beat = 60 / bpm
        bar = beat * 4
        bars = 16
        total = bar * bars
        out = np.zeros(int(SR * total) + SR)
        for b in range(bars):
            root, q = prog[b % len(prog)]
            start = int(SR * b * bar)
            p = soft_pad(chord_freqs(root, q, 3), bar + 0.4) * 0.5
            out[start:start + len(p)] += p
            bass = fade(lp_fast(tone(hz(root, 2), bar, "tri"), 400) * env(int(SR * bar), 0.01, bar, 1.5) * 0.45, 0.0, 0.02)  # the fade stops a click at every bar line
            out[start:start + len(bass)] += bass
            for s in range(8):
                if (s + b) % 3 == 2 and mood in ("sad", "warm"):
                    continue
                n = scale[(s * 2 + b) % len(scale)]
                octv = 5 if s % 2 else 4
                pl = ks_pluck(hz(n, octv), beat * 1.5, 0.995) * 0.18
                i0 = start + int(SR * s * beat / 2)
                out[i0:i0 + len(pl)] += pl[: max(0, len(out) - i0)]
            if drums != "none":
                for s in range(4):
                    i0 = start + int(SR * s * beat)
                    if drums in ("full", "pulse") or s in (0, 2):
                        k = kick() * (0.5 if drums == "light" else 0.7)
                        out[i0:i0 + len(k)] += k
                    for h in range(2):
                        j = i0 + int(SR * h * beat / 2)
                        hh = hat() * (0.6 if drums == "light" else 1)
                        out[j:j + len(hh)] += hh
        # seamless loop: notes still ringing at the end wrap around to the start, exactly as they would on the repeat.
        # (The old version faded the loop out and back in, which left a one-second hole in the bed on every repeat.)
        cut = int(SR * total)
        tail = out[cut:].copy()
        out = out[:cut]
        out[: len(tail)] += tail
        # stereo, and the same average level for every mood so one mix setting fits them all
        save(os.path.join(MUS_DIR, f"{mood}.wav"), level(widen(out), 0.11, 0.9), stereo=True)
        print("music", mood, f"{total:.1f}s")


if __name__ == "__main__":
    names = build_sfx()
    print("sfx:", len(names))
    print("ambience:", len(build_ambience()))
    build_music()
    with open(os.path.join(ROOT, "public", ".audio-version"), "w") as f:
        f.write(VERSION)
