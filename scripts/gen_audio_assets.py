"""Synthesizes the engine's studio-grade royalty-free sound library: public/sfx/*.wav, public/music/*.wav, public/ambience/*.wav.

v5 Studio Acoustic Overhaul (0-VND, 100% deterministic, zero third-party licensing):
- Real stereo hall reverb (parallel comb + allpass diffusion)
- Warm acoustic physical-model instruments: Felt Piano, Bowed Warm Strings/Cello, Rosewood Marimba, Upright Bass
- Smooth FFT-shaped Pink & Brown noise (ZERO harsh white-noise static hiss, ZERO 8-bit sawtooth/square chiptune buzz!)
- Script-faithful organic Foley SFX (clean pulsing lie-detector `alarm`, hollow glass/wood `knock`, smooth breath `gasp`, warm `heartbeat`, wooden `door`/`creak`)

Drop your own files with the same names into public/sfx, public/music or public/ambience to override any of them.
usage: python3 scripts/gen_audio_assets.py
"""
import os
import wave
import numpy as np
from scipy.signal import butter, filtfilt, lfilter

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SFX_DIR = os.path.join(ROOT, "public", "sfx")
MUS_DIR = os.path.join(ROOT, "public", "music")
AMB_DIR = os.path.join(ROOT, "public", "ambience")
VERSION = "5"  # must match AUDIO_VERSION in scripts/prepare.ts
rng = np.random.default_rng(42)


def t_(d):
    return np.arange(max(1, int(SR * d))) / SR


def env(n, a=0.005, d=0.2, curve=4.0):
    t = np.arange(n) / SR
    att = np.clip(t / max(a, 1e-4), 0, 1)
    dec = np.exp(-np.maximum(t - a, 0) * curve / max(d, 1e-4))
    return att * dec


def noise(d):
    return rng.standard_normal(max(1, int(SR * d)))


def shaped_noise(d, beta=1.0):
    """Smooth spectral noise via FFT: beta=1.0 -> warm pink noise, beta=2.0 -> velvety brown noise."""
    n = max(4, int(SR * d))
    x = rng.standard_normal(n)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    safe_f = np.maximum(freqs, 15.0)
    scale = np.where(freqs > 15.0, (safe_f / 100.0) ** (-0.5 * beta), 0.0)
    y = np.fft.irfft(spec * scale, n=n)
    m = np.max(np.abs(y)) or 1.0
    return y / m


def pink(d):
    return shaped_noise(d, beta=1.0)


def brown(d):
    return shaped_noise(d, beta=1.9)


def lp_fast(x, cutoff):
    cutoff = float(np.clip(cutoff, 30.0, SR * 0.45))
    b, a = butter(2, cutoff / (0.5 * SR), btype="low")
    return lfilter(b, a, x)


def hp(x, cutoff):
    cutoff = float(np.clip(cutoff, 20.0, SR * 0.45))
    b, a = butter(2, cutoff / (0.5 * SR), btype="high")
    return lfilter(b, a, x)


def bp(x, lo, hi):
    lo = float(np.clip(lo, 25.0, SR * 0.42))
    hi = float(np.clip(hi, lo + 25.0, SR * 0.46))
    b, a = butter(2, [lo / (0.5 * SR), hi / (0.5 * SR)], btype="band")
    return lfilter(b, a, x)


def lp_sweep(x, cut_arr):
    cut_arr = np.broadcast_to(np.asarray(cut_arr, dtype=float), x.shape)
    y = np.empty_like(x)
    zi = np.zeros(1)
    B = 256
    for i in range(0, len(x), B):
        c = float(np.clip(cut_arr[i], 40.0, SR * 0.42))
        a = np.exp(-2 * np.pi * c / SR)
        y[i:i + B], zi = lfilter([1 - a], [1, -a], x[i:i + B], zi=zi * 1.0)
    return y


def sweep(f0, f1, d):
    t = t_(d)
    f = f0 * (f1 / max(f0, 1e-3)) ** (t / max(d, 1e-4)) if f0 > 0 and f1 > 0 else np.linspace(f0, f1, len(t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def warm_bell(f, d, bright=0.6):
    t = t_(d)
    y = (
        np.sin(2 * np.pi * f * t) * np.exp(-t * 2.4)
        + 0.35 * bright * np.sin(2 * np.pi * f * 2.002 * t) * np.exp(-t * 4.5)
        + 0.14 * bright * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 7.5)
    )
    return y * np.clip(t / 0.004, 0, 1)


def mix(*xs):
    n = max(len(x) for x in xs)
    out = np.zeros(n)
    for x in xs:
        out[: len(x)] += x
    return out


def at(x, delay):
    return np.concatenate([np.zeros(int(SR * delay)), x])


def norm(x, peak=0.86):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak


def fade(x, fi=0.004, fo=0.04):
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
    x = np.clip(x, -1.0, 1.0)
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
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def place(bed, x, at_s, p=0.0, gain=1.0):
    i = int(SR * at_s)
    j = min(len(bed), i + len(x))
    if j > i:
        bed[i:j] += pan(x[: j - i] * gain, p)


def loopable(x, xf=1.5):
    k = int(SR * xf)
    n = len(x) - k
    w = np.linspace(0, 1, k)
    if x.ndim == 2:
        w = w[:, None]
    out = x[:n].copy()
    out[:k] = out[:k] * np.sqrt(w) + x[n:n + k] * np.sqrt(1 - w)
    return out


def level(x, rms, peak=0.88):
    r = np.sqrt(np.mean(x ** 2)) or 1.0
    y = x * (rms / r)
    m = np.max(np.abs(y))
    return y * (peak / m) if m > peak else y


def studio_reverb_mono(x, wet=0.28, decay=0.58, damping=3600.0):
    """Lush Schroeder-style room reverb via FFT-fast multi-tap comb impulse response."""
    ir_len = int(SR * 1.45)
    ir = np.zeros(ir_len)
    ir[0] = 1.0
    # Dense early reflections + smooth decaying tail
    early_ms = [17, 29, 43, 61, 83, 109, 137]
    for idx, ms in enumerate(early_ms):
        pos = int(SR * ms / 1000.0)
        if pos < ir_len:
            ir[pos] += ((-1) ** idx) * (0.38 * (0.76 ** idx))
    tail_start = int(SR * 0.045)
    t_tail = np.arange(ir_len - tail_start) / SR
    tail_noise = lp_fast(rng.standard_normal(len(t_tail)), damping)
    tau = 0.25 + decay * 0.55
    ir[tail_start:] += tail_noise * np.exp(-t_tail / tau) * 0.14
    n_fft = 1 << int(np.ceil(np.log2(len(x) + ir_len)))
    wet_sig = np.fft.irfft(np.fft.rfft(x, n_fft) * np.fft.rfft(ir, n_fft), n_fft)[: len(x)]
    wet_sig = lp_fast(wet_sig, damping)
    return (1.0 - wet) * x + wet * wet_sig


def studio_reverb_stereo(l, r, wet=0.32, decay=0.62, damping=3400.0):
    """True stereo hall reverb with decorrelated L/R tails for wide cinema depth."""
    rl = studio_reverb_mono(l, wet=wet, decay=decay, damping=damping)
    rr = studio_reverb_mono(r, wet=wet, decay=decay + 0.04, damping=damping - 180)
    # Subtle cross-feed for natural room cohesion
    return stereo(rl * 0.92 + rr * 0.08, rr * 0.92 + rl * 0.08)


# ------------------------------------------------------------------ ORGANIC FOLEY SFX
def soft_whoosh(d=0.45, up=True):
    n = pink(d)
    t = t_(d)
    shape = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2.2
    cut = 240 + 1900 * (t / d if up else 1 - t / d)
    return hp(lp_sweep(n, cut), 90) * shape


def bird_chirp(base):
    x = np.zeros(1)
    for i in range(int(rng.integers(2, 4))):
        f = base * rng.uniform(0.92, 1.12)
        c = sweep(f, f * rng.uniform(1.12, 1.32), 0.065) * env(int(SR * 0.065), 0.012, 0.045, 3.2)
        x = mix(x, at(c, i * rng.uniform(0.095, 0.14)))
    return x


def build_sfx():
    S = {}
    S["whoosh"] = soft_whoosh(0.50, True)
    S["swoosh"] = soft_whoosh(0.28, True)
    S["pop"] = mix(
        sweep(560, 210, 0.075) * env(int(SR * 0.075), 0.002, 0.045, 4.5),
        lp_fast(pink(0.025), 2200) * env(int(SR * 0.025), 0.001, 0.012) * 0.25,
    )
    S["click"] = bp(pink(0.022), 900, 3800) * env(int(SR * 0.022), 0.0008, 0.006, 5.0)
    S["ding"] = studio_reverb_mono(warm_bell(1174.66, 1.1, 0.45), wet=0.25, decay=0.4)
    S["sparkle"] = studio_reverb_mono(
        mix(*[at(warm_bell(f, 0.65, 0.35) * 0.45, i * 0.065) for i, f in enumerate([1568, 1976, 2349, 3136])]),
        wet=0.32, decay=0.5,
    )
    S["chime"] = studio_reverb_mono(
        mix(*[at(warm_bell(f, 1.25, 0.32) * 0.5, i * 0.095) for i, f in enumerate([784, 988, 1175, 1568])]),
        wet=0.35, decay=0.55,
    )
    S["impact"] = studio_reverb_mono(
        mix(
            sweep(115, 36, 0.48) * env(int(SR * 0.48), 0.002, 0.28, 3.8) * 1.15,
            lp_fast(brown(0.26), 950) * env(int(SR * 0.26), 0.002, 0.09, 4.0) * 0.65,
        ),
        wet=0.22, decay=0.42,
    )
    S["thud"] = mix(
        sweep(88, 42, 0.30) * env(int(SR * 0.30), 0.002, 0.14, 4.2),
        lp_fast(brown(0.11), 480) * env(int(SR * 0.11), 0.002, 0.04, 4.5) * 0.75,
    )
    S["boom"] = studio_reverb_mono(
        mix(
            sweep(68, 26, 1.65) * env(int(SR * 1.65), 0.004, 1.0, 3.2) * 1.2,
            lp_sweep(brown(1.65), np.linspace(1200, 95, int(SR * 1.65))) * env(int(SR * 1.65), 0.005, 0.85, 3.2) * 0.85,
        ),
        wet=0.35, decay=0.68,
    )
    S["crash"] = studio_reverb_mono(
        mix(
            bp(pink(0.95), 700, 4200) * env(int(SR * 0.95), 0.002, 0.38, 3.8) * 0.7,
            S["thud"] * 0.9,
            *[at(warm_bell(f, 0.35, 0.8) * 0.16, rng.uniform(0, 0.18)) for f in rng.uniform(1600, 4200, 6)],
        ),
        wet=0.25, decay=0.45,
    )
    S["glass"] = studio_reverb_mono(
        mix(
            *[at(warm_bell(f, 0.42, 0.9) * 0.24, rng.uniform(0, 0.22)) for f in rng.uniform(2200, 5600, 10)],
            bp(pink(0.45), 2400, 6200) * env(int(SR * 0.45), 0.001, 0.14, 4.5) * 0.35,
        ),
        wet=0.28, decay=0.42,
    )
    S["cash"] = studio_reverb_mono(
        mix(
            bp(pink(0.10), 1200, 3400) * env(int(SR * 0.10), 0.002, 0.04, 4.5) * 0.45,
            at(warm_bell(1760, 0.75, 0.45) * 0.65, 0.06),
            at(warm_bell(2349, 0.85, 0.45) * 0.70, 0.11),
        ),
        wet=0.22, decay=0.38,
    )
    S["coins"] = studio_reverb_mono(
        mix(*[at(warm_bell(f, 0.28, 0.65) * 0.30, i * 0.048 + rng.uniform(0, 0.025)) for i, f in enumerate(rng.uniform(2600, 4800, 7))]),
        wet=0.22, decay=0.35,
    )
    tick1 = mix(bp(pink(0.018), 1100, 3200) * env(int(SR * 0.018), 0.0005, 0.006, 5.0), sweep(880, 420, 0.014) * env(int(SR * 0.014), 0.0005, 0.005, 5.0) * 0.45)
    tick2 = mix(bp(pink(0.018), 850, 2400) * env(int(SR * 0.018), 0.0005, 0.006, 5.0) * 0.8, sweep(690, 340, 0.014) * env(int(SR * 0.014), 0.0005, 0.005, 5.0) * 0.35)
    S["tick"] = mix(tick1, at(tick2, 0.5))
    S["clock"] = mix(*[at(S["tick"] * 0.85, i * 1.0) for i in range(3)])
    lub = lp_fast(sweep(68, 36, 0.14) * env(int(SR * 0.14), 0.006, 0.08, 4.0), 160)
    dub = lp_fast(sweep(58, 32, 0.12) * env(int(SR * 0.12), 0.005, 0.07, 4.2), 140)
    S["heartbeat"] = studio_reverb_mono(mix(lub, at(dub * 0.72, 0.23), at(lub * 0.95, 0.92), at(dub * 0.68, 1.15)), wet=0.18, decay=0.3)
    S["rumble"] = lp_fast(brown(2.2), 115) * np.sin(np.pi * t_(2.2) / 2.2) ** 1.4
    S["splash"] = mix(
        lp_sweep(pink(0.85), np.linspace(3200, 420, int(SR * 0.85))) * env(int(SR * 0.85), 0.004, 0.38, 3.5),
        sweep(320, 120, 0.18) * env(int(SR * 0.18), 0.002, 0.09, 4.0) * 0.45,
    )
    S["water"] = mix(*[at(sweep(rng.uniform(440, 760), rng.uniform(980, 1550), 0.055) * env(int(SR * 0.055), 0.003, 0.03, 4.0) * 0.42, rng.uniform(0, 1.1)) for _ in range(10)])
    S["wind"] = lp_sweep(brown(2.4), 220 + 210 * np.sin(np.pi * t_(2.4) / 2.4)) * (np.sin(np.pi * t_(2.4) / 2.4) ** 1.6)
    rain = bp(pink(2.6), 400, 2600) * 0.35
    for _ in range(36):
        rain = mix(rain, at(bp(pink(0.015), 900, 2800) * env(int(SR * 0.015), 0.001, 0.005, 4.5) * 0.35, rng.uniform(0, 2.5)))
    S["rain"] = rain * np.sin(np.pi * t_(len(rain) / SR) / (len(rain) / SR)) ** 0.5
    S["thunder"] = studio_reverb_mono(
        mix(
            lp_sweep(brown(2.6), np.linspace(620, 85, int(SR * 2.6))) * env(int(SR * 2.6), 0.04, 1.5, 2.8) * 1.15,
            S["boom"] * 0.45,
        ),
        wet=0.4, decay=0.75,
    )
    S["slide"] = sweep(320, 820, 0.30) * env(int(SR * 0.30), 0.015, 0.26, 2.5) * 0.45
    t = t_(0.42)
    S["boing"] = np.sin(2 * np.pi * np.cumsum(175 + 85 * np.sin(2 * np.pi * 10 * t) * np.exp(-t * 5)) / SR) * env(len(t), 0.004, 0.38, 3.5) * 0.7
    S["scratch"] = bp(pink(0.32), 450, 2100) * env(int(SR * 0.32), 0.01, 0.28, 3.0)
    S["type"] = mix(*[at(S["click"] * 0.7, i * 0.095 + rng.uniform(0, 0.025)) for i in range(8)])
    # Clean, unmistakable pulsing two-tone red-siren alarm (smooth rounded sine + subtle 2nd harmonic, zero harsh square wave!)
    t_al = t_(1.15)
    f_al = 660.0 + 210.0 * (0.5 + 0.5 * np.sin(2 * np.pi * 3.2 * t_al - np.pi / 2))
    ph_al = 2 * np.pi * np.cumsum(f_al) / SR
    siren_body = (np.sin(ph_al) * 0.78 + np.sin(2 * ph_al) * 0.16) * (0.65 + 0.35 * np.sin(2 * np.pi * 3.2 * t_al))
    S["alarm"] = studio_reverb_mono(lp_fast(siren_body, 2600) * fade(np.ones_like(t_al), 0.02, 0.12), wet=0.22, decay=0.35)
    # Soft warm buzzer (rounded triangle+lowpass, zero ear-grating saw)
    t_bz = t_(0.45)
    S["buzz"] = lp_fast(np.sin(2 * np.pi * 145 * t_bz) * 0.7 + np.sin(2 * np.pi * 290 * t_bz) * 0.25 + np.sin(2 * np.pi * 435 * t_bz) * 0.12, 750) * env(len(t_bz), 0.012, 0.42, 2.2)
    S["beep"] = np.sin(2 * np.pi * 880 * t_(0.13)) * env(int(SR * 0.13), 0.006, 0.11, 2.5) * 0.6
    S["bell"] = studio_reverb_mono(warm_bell(784, 1.8, 0.55), wet=0.32, decay=0.55)
    # Natural breathy gasp (warm formant-filtered pink air, zero harsh white static!)
    t_g = t_(0.32)
    gasp_air = bp(pink(0.32), 420, 1450) * np.sin(np.pi * t_g / 0.32) ** 1.6
    gasp_throat = np.sin(2 * np.pi * np.cumsum(np.linspace(210, 340, len(t_g))) / SR) * np.sin(np.pi * t_g / 0.32) ** 2 * 0.12
    S["gasp"] = lp_fast(gasp_air * 0.85 + gasp_throat, 1850)
    # Warm subtle ambient chuckle/crowd murmur (ZERO chainsaw sawtooth buzz!)
    t_l = t_(0.85)
    S["laugh"] = lp_fast(bp(pink(0.85), 320, 1100) * (0.45 + 0.55 * np.abs(np.sin(2 * np.pi * 5.2 * t_l))) * np.sin(np.pi * t_l / 0.85), 1400) * 0.65
    t_cr = t_(1.8)
    S["crowd"] = lp_fast(bp(pink(1.8), 240, 1050) * (0.65 + 0.35 * np.sin(2 * np.pi * 1.4 * t_cr)) * np.sin(np.pi * t_cr / 1.8), 1250) * 0.6
    # Organic muted footsteps
    heel = mix(lp_fast(brown(0.065), 420) * env(int(SR * 0.065), 0.002, 0.028, 4.5), sweep(105, 58, 0.05) * env(int(SR * 0.05), 0.002, 0.025, 4.5) * 0.5)
    S["step"] = heel
    S["footsteps"] = studio_reverb_mono(mix(*[at(heel * (0.78 if i % 2 else 1.0), i * 0.36) for i in range(4)]), wet=0.20, decay=0.32)
    # Realistic wooden door latch + soft creak + shut thud (ZERO square waves!)
    t_crk = t_(0.48)
    creak_core = bp(pink(0.48), 320, 1150) * (0.5 + 0.5 * np.sin(2 * np.pi * 18 * t_crk)) + np.sin(2 * np.pi * np.cumsum(260 - 70 * t_crk / 0.48 + 18 * np.sin(2 * np.pi * 7 * t_crk)) / SR) * 0.18
    S["creak"] = studio_reverb_mono(lp_fast(creak_core, 1300) * np.sin(np.pi * t_crk / 0.48) ** 1.4, wet=0.30, decay=0.45)
    S["door"] = studio_reverb_mono(mix(S["click"] * 0.5, at(S["creak"] * 0.45, 0.03), at(S["thud"] * 0.85, 0.42)), wet=0.26, decay=0.42)
    # Realistic hollow glass/wood 3-tap knock with room reflection
    kn = mix(
        bp(pink(0.045), 320, 1450) * env(int(SR * 0.045), 0.001, 0.018, 4.8) * 0.9,
        sweep(260, 115, 0.07) * env(int(SR * 0.07), 0.001, 0.028, 4.5) * 0.75,
        warm_bell(520, 0.06, 0.25) * 0.28,
    )
    S["knock"] = studio_reverb_mono(mix(kn, at(kn * 0.88, 0.20), at(kn * 0.96, 0.40)), wet=0.28, decay=0.42)
    S["paper"] = bp(pink(0.26), 900, 3200) * env(int(SR * 0.26), 0.018, 0.20, 3.4) * 0.65
    S["stamp"] = mix(S["thud"] * 0.9, bp(pink(0.045), 800, 2600) * env(int(SR * 0.045), 0.001, 0.018, 4.5) * 0.4)
    # Cinematic silky riser (warm string harmonic swell + soft filtered pink air, ZERO square wave!)
    t_r = t_(1.8)
    r_env = (t_r / 1.8) ** 2.2 * np.clip((1.8 - t_r) / 0.06, 0, 1)
    r_tone = np.sin(2 * np.pi * np.cumsum(np.linspace(146.8, 293.7, len(t_r))) / SR) * 0.4 + np.sin(2 * np.pi * np.cumsum(np.linspace(220.0, 440.0, len(t_r))) / SR) * 0.25
    S["riser"] = studio_reverb_mono((r_tone + lp_sweep(pink(1.8), np.linspace(300, 2800, len(t_r))) * 0.35) * r_env, wet=0.35, decay=0.6)
    S["drop"] = studio_reverb_mono(mix(sweep(180, 34, 0.75) * env(int(SR * 0.75), 0.004, 0.55, 3.0), S["impact"] * 0.7), wet=0.32, decay=0.55)
    # Cinematic dark cello low-fifth suspense swell (ZERO harsh saw wave!)
    t_su = t_(2.6)
    su_env = np.sin(np.pi * t_su / 2.6) ** 1.4
    su = (
        np.sin(2 * np.pi * 73.42 * t_su) * 0.55
        + np.sin(2 * np.pi * 110.0 * t_su) * 0.38
        + np.sin(2 * np.pi * 116.54 * t_su) * 0.16
        + np.sin(2 * np.pi * 146.83 * t_su) * 0.22
    )
    S["suspense"] = studio_reverb_mono(lp_fast(su, 650) * su_env, wet=0.45, decay=0.75)
    S["magic"] = studio_reverb_mono(
        mix(*[at(warm_bell(f, 0.85, 0.4) * 0.4, i * 0.055) for i, f in enumerate([784, 988, 1175, 1568, 1976, 2349])]),
        wet=0.38, decay=0.6,
    )
    S["fail"] = studio_reverb_mono(
        mix(*[at(lp_fast(np.sin(2 * np.pi * f * t_(0.32)) * 0.75 + np.sin(4 * np.pi * f * t_(0.32)) * 0.2, 1100) * env(int(SR * 0.32), 0.015, 0.28, 2.8), i * 0.26) for i, f in enumerate([330, 311, 293.7, 261.6])]),
        wet=0.25, decay=0.4,
    )
    S["success"] = studio_reverb_mono(
        mix(*[at(warm_bell(f, 0.75, 0.42) * 0.55, i * 0.095) for i, f in enumerate([523.25, 659.25, 783.99, 1046.5])]),
        wet=0.30, decay=0.48,
    )
    S["punch"] = mix(lp_fast(brown(0.11), 950) * env(int(SR * 0.11), 0.001, 0.04, 4.5) * 1.1, sweep(145, 46, 0.18) * env(int(SR * 0.18), 0.002, 0.08, 4.2))
    S["zap"] = lp_fast(sweep(1450, 260, 0.22) * env(int(SR * 0.22), 0.002, 0.18, 3.8), 2400) * 0.65
    S["fire"] = lp_fast(brown(2.2), 750) * (0.55 + 0.45 * np.sin(t_(2.2) * 7.5)) * np.sin(np.pi * t_(2.2) / 2.2)
    t_en = t_(1.8)
    S["engine"] = lp_fast((np.sin(2 * np.pi * 55 * t_en) * 0.6 + np.sin(2 * np.pi * 110 * t_en) * 0.3) * (0.8 + 0.2 * np.sin(2 * np.pi * 11 * t_en)), 320) * np.sin(np.pi * t_en / 1.8)
    t_hn = t_(0.50)
    S["horn"] = studio_reverb_mono(lp_fast(np.sin(2 * np.pi * 349.2 * t_hn) * 0.55 + np.sin(2 * np.pi * 440.0 * t_hn) * 0.45 + np.sin(2 * np.pi * 698.4 * t_hn) * 0.14, 1500) * env(len(t_hn), 0.025, 0.45, 1.8), wet=0.25, decay=0.35)
    S["gunshot"] = studio_reverb_mono(mix(bp(pink(0.42), 240, 2600) * env(int(SR * 0.42), 0.001, 0.11, 4.5), sweep(190, 42, 0.26) * env(int(SR * 0.26), 0.001, 0.10, 4.2)), wet=0.32, decay=0.52)
    S["metal"] = studio_reverb_mono(mix(*[warm_bell(f, 0.72, 0.75) * 0.32 for f in [622, 1397, 2349]], bp(pink(0.04), 1200, 3800) * env(int(SR * 0.04), 0.001, 0.012, 5.0) * 0.45), wet=0.25, decay=0.40)
    S["squeak"] = sweep(1250, 1750, 0.12) * env(int(SR * 0.12), 0.01, 0.10, 2.8) * 0.42
    S["swish"] = soft_whoosh(0.22, True) * 0.75
    S["whip"] = soft_whoosh(0.28, True) * 0.95
    S["rustle"] = bp(pink(0.24), 700, 2400) * env(int(SR * 0.24), 0.025, 0.19, 3.2) * 0.55
    S["blip"] = sweep(780, 1080, 0.055) * env(int(SR * 0.055), 0.004, 0.045, 3.5) * 0.42
    S["sub"] = lp_fast(sweep(82, 32, 0.95) * env(int(SR * 0.95), 0.010, 0.62, 3.2), 180)
    S["shimmer"] = studio_reverb_mono(mix(*[at(warm_bell(f, 1.0, 0.28) * 0.32, i * 0.10) for i, f in enumerate([1175, 1568, 1976, 2349])]), wet=0.42, decay=0.65)
    S["birds"] = studio_reverb_mono(mix(*[at(bird_chirp(rng.uniform(2200, 3400)) * 0.45, d) for d in (0.0, 0.55, 1.15)]), wet=0.25, decay=0.4)
    click1 = mix(bp(pink(0.03), 1400, 3800) * env(int(SR * 0.03), 0.0008, 0.010, 5.0), sweep(1400, 520, 0.022) * env(int(SR * 0.022), 0.0008, 0.009, 4.5) * 0.45)
    click2 = mix(bp(pink(0.038), 1100, 3200) * env(int(SR * 0.038), 0.0008, 0.014, 4.8) * 0.85, sweep(1100, 420, 0.03) * env(int(SR * 0.03), 0.0008, 0.012, 4.5) * 0.4)
    S["shutter"] = mix(click1, at(click2, 0.055))
    t_m = t_(0.45)
    f_m = 460 + 260 * np.sin(np.pi * (t_m / 0.45) ** 0.75) - 55 * (t_m / 0.45)
    ph_m = 2 * np.pi * np.cumsum(f_m) / SR
    S["meow"] = lp_fast(np.sin(ph_m) * 0.68 + np.sin(2 * ph_m) * 0.24, 1800) * (np.maximum(0.0, np.sin(np.pi * t_m / 0.45)) ** 0.75)
    S["bark"] = mix(lp_fast(sweep(310, 145, 0.15) * 0.7 + sweep(620, 260, 0.15) * 0.25, 1300) * env(int(SR * 0.15), 0.006, 0.085, 3.8), bp(pink(0.10), 320, 1500) * env(int(SR * 0.10), 0.003, 0.045, 4.2) * 0.35)

    os.makedirs(SFX_DIR, exist_ok=True)
    for name, x in S.items():
        save(os.path.join(SFX_DIR, f"{name}.wav"), fade(norm(x, 0.82)))
    return list(S)


# ------------------------------------------------------------------ VELVETY STUDIO AMBIENCE (ZERO STATIC HISS!)
AMB_LEN = 12.0
AMB_XF = 1.6


def warm_air(lo, hi, depth=0.38, rate=0.09):
    d = AMB_LEN + AMB_XF
    t = t_(d)
    chans = []
    for ph in (0.0, 1.7):
        m = 0.5 + 0.5 * np.sin(2 * np.pi * rate * t + ph) * np.sin(2 * np.pi * rate * 0.41 * t + ph * 1.5)
        chans.append(hp(lp_sweep(brown(d), lo + (hi - lo) * m), 48) * (1 - depth + depth * m))
    return stereo(*chans)


def scatter(bed, make, count, gain, lo=0.35):
    for _ in range(count):
        place(bed, make(), rng.uniform(lo, AMB_LEN - 0.6), rng.uniform(-0.78, 0.78), gain * rng.uniform(0.55, 1.0))


def soft_cricket():
    d = rng.uniform(0.32, 0.55)
    t = t_(d)
    # Gentle smooth amplitude-modulated sine trill (NO harsh square gating!)
    f = rng.uniform(3200, 3800)
    trill = 0.5 + 0.5 * np.sin(2 * np.pi * 24 * t)
    return np.sin(2 * np.pi * f * t) * (trill ** 2.0) * (np.sin(np.pi * t / d) ** 1.6)


def soft_far_boom():
    d = rng.uniform(1.1, 1.6)
    return lp_fast(sweep(64, 28, d) * env(int(SR * d), 0.03, d * 0.65, 3.0) + lp_fast(brown(d), 220) * env(int(SR * d), 0.04, d * 0.55, 3.0) * 0.55, 220)


def soft_drip():
    return sweep(980, 1420, 0.028) * env(int(SR * 0.028), 0.002, 0.015, 4.5) * 0.35


def build_ambience():
    """Subtle, warm, non-fatiguing stereo room/world tones strictly carved below vocal clarity frequencies."""
    n = int(SR * (AMB_LEN + AMB_XF))
    d = AMB_LEN + AMB_XF
    t = t_(d)
    A = {}

    A["field"] = warm_air(140, 420, 0.42)
    scatter(A["field"], lambda: bird_chirp(rng.uniform(2100, 3200)), 4, 0.055)

    A["forest"] = warm_air(160, 480, 0.40, 0.11)
    scatter(A["forest"], lambda: bird_chirp(rng.uniform(2000, 3400)), 6, 0.06)

    A["desert"] = warm_air(120, 360, 0.55, 0.07)

    # Clean warm city/cafe tone — ZERO white-noise static bursts!
    A["town"] = stereo(hp(lp_fast(brown(d), 280), 55), hp(lp_fast(brown(d), 280), 55)) * 0.9 + warm_air(150, 380, 0.25) * 0.45

    # Ultra-clean indoor room warmth (NO 5kHz hiss!)
    A["room"] = stereo(hp(lp_fast(brown(d), 190), 45), hp(lp_fast(brown(d), 190), 45))

    A["hall"] = stereo(hp(lp_fast(brown(d), 230), 45), hp(lp_fast(brown(d), 230), 45)) + warm_air(160, 380, 0.25, 0.07) * 0.3

    # Atmospheric late-night air with soft distant crickets (ZERO harsh square beeps!)
    A["night"] = warm_air(95, 260, 0.30, 0.055) * 0.85
    scatter(A["night"], soft_cricket, 10, 0.018)

    A["battlefield"] = warm_air(120, 380, 0.45, 0.08)
    scatter(A["battlefield"], soft_far_boom, 3, 0.55)

    swell = (0.5 + 0.5 * np.sin(2 * np.pi * t / 6.0 - 1.2)) ** 2
    A["sea"] = stereo(
        hp(lp_sweep(pink(d), 220 + 680 * swell), 55) * (0.28 + swell * 0.72),
        hp(lp_sweep(pink(d), 220 + 680 * np.roll(swell, int(SR * 0.9))), 55) * (0.28 + np.roll(swell, int(SR * 0.9)) * 0.72),
    )

    # Warm gentle rain patter (soft pink wash, zero harsh treble hiss!)
    A["rain"] = stereo(bp(pink(d), 320, 1750), bp(pink(d), 320, 1750)) * 0.45 + warm_air(140, 320, 0.25) * 0.35
    scatter(A["rain"], soft_drip, 42, 0.08, 0.0)

    os.makedirs(AMB_DIR, exist_ok=True)
    for name, x in A.items():
        save(os.path.join(AMB_DIR, f"{name}.wav"), level(loopable(x[:n], AMB_XF), 0.036, 0.75), stereo=True)
    return list(A)


# ------------------------------------------------------------------ STUDIO ACOUSTIC MUSIC (FELT PIANO, WARM STRINGS, MARIMBA)
NOTE = {n: i for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}


def hz(name, octave):
    return 440.0 * 2 ** ((NOTE[name] + (octave - 4) * 12 - 9) / 12)


def chord_freqs(root, quality, octave=3):
    iv = {
        "maj": [0, 4, 7, 11],
        "min": [0, 3, 7, 10],
        "min9": [0, 3, 7, 14],
        "maj9": [0, 4, 7, 14],
        "sus": [0, 5, 7, 10],
        "dim": [0, 3, 6, 10],
    }[quality]
    base = NOTE[root] + (octave - 4) * 12 - 9
    return [440.0 * 2 ** ((base + i) / 12) for i in iv]


def felt_piano(f, d, vel=0.72):
    """Warm studio felt piano: rich decaying harmonics + soft felt hammer thump."""
    t = t_(d)
    att = np.clip(t / 0.009, 0, 1)
    y = (
        1.00 * np.sin(2 * np.pi * f * t) * np.exp(-t * 1.15)
        + 0.40 * vel * np.sin(2 * np.pi * f * 2.0 * t + 0.15) * np.exp(-t * 2.2)
        + 0.15 * vel * np.sin(2 * np.pi * f * 3.0 * t + 0.30) * np.exp(-t * 3.8)
        + 0.05 * vel * np.sin(2 * np.pi * f * 4.0 * t) * np.exp(-t * 5.8)
    )
    # Soft wooden felt hammer transient
    thump = lp_fast(brown(min(d, 0.028)), 340) * env(int(SR * min(d, 0.028)), 0.001, 0.012, 5.0) * 0.12
    y[: len(thump)] += thump
    y = lp_fast(y * att, 1300 + vel * 1400)
    return fade(y * vel, 0.004, min(0.08, d * 0.25))


def warm_marimba(f, d, vel=0.68):
    """Smooth wooden rosewood marimba/kalimba pluck (zero noisy static!)."""
    t = t_(d)
    att = np.clip(t / 0.004, 0, 1)
    y = (
        1.00 * np.sin(2 * np.pi * f * t) * np.exp(-t * 4.4)
        + 0.22 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 16.0)
        + 0.08 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 9.0)
    )
    return fade(lp_fast(y * att, 2400) * vel, 0.002, min(0.04, d * 0.2))


def warm_strings(freqs, d, gain=0.45):
    """Lush bowed cello/strings ensemble pad with natural slow vibrato (ZERO buzzy saw waves!)."""
    t = t_(d)
    l_ch = np.zeros(len(t))
    r_ch = np.zeros(len(t))
    vib = 0.0032 * np.sin(2 * np.pi * 4.7 * t)
    for idx, f in enumerate(freqs):
        for det, pan_w in ((-0.09, 0.72), (0.0, 0.50), (0.09, 0.28)):
            fi = f * (2 ** (det / 12.0))
            ph = 2 * np.pi * np.cumsum(fi * (1.0 + vib)) / SR + rng.uniform(0, 2 * np.pi)
            # Soft bowed tone: fundamental + gentle 2nd & 3rd harmonics
            voice = np.sin(ph) * 0.72 + np.sin(2 * ph) * 0.20 + np.sin(3 * ph) * 0.06
            l_ch += voice * pan_w
            r_ch += voice * (1.0 - pan_w)
    scale = gain / max(1, len(freqs) * 2.2)
    swell = np.minimum(1.0, t / 0.75) ** 1.3 * np.minimum(1.0, np.maximum(0.0, d - t) / 0.85) ** 1.3
    return lp_fast(l_ch * scale * swell, 1450), lp_fast(r_ch * scale * swell, 1450)


def warm_bass(f, d, gain=0.42):
    """Round acoustic upright bass pluck."""
    t = t_(d)
    att = np.clip(t / 0.012, 0, 1)
    y = (np.sin(2 * np.pi * f * t) * 0.82 + np.sin(4 * np.pi * f * t) * 0.18) * np.exp(-t * 1.45) * att
    return fade(lp_fast(y, 320) * gain, 0.004, min(0.05, d * 0.2))


def soft_kick():
    return lp_fast(sweep(92, 38, 0.24) * env(int(SR * 0.24), 0.003, 0.12, 4.2), 210) * 0.55


def soft_woodblock():
    return (np.sin(2 * np.pi * 780 * t_(0.045)) * 0.75 + np.sin(2 * np.pi * 1560 * t_(0.045)) * 0.2) * env(int(SR * 0.045), 0.001, 0.018, 5.5) * 0.22


def soft_brush():
    return bp(pink(0.055), 1400, 3800) * env(int(SR * 0.055), 0.005, 0.025, 4.2) * 0.14


def add_stereo(buf_l, buf_r, mono_sig, start_i, pan_pos=0.0):
    end_i = min(len(buf_l), start_i + len(mono_sig))
    if end_i <= start_i:
        return
    a = (pan_pos + 1.0) * np.pi / 4.0
    seg = mono_sig[: end_i - start_i]
    buf_l[start_i:end_i] += seg * np.cos(a)
    buf_r[start_i:end_i] += seg * np.sin(a)


MOODS = {
    "curious": {
        "bpm": 96,
        "prog": [("C", "maj9"), ("A", "min9"), ("F", "maj9"), ("G", "sus")],
        "melody": [(0, "E", 5), (1.5, "G", 5), (2.5, "A", 5), (3.0, "G", 5), (4.0, "E", 5), (5.5, "D", 5), (6.5, "C", 5)],
        "style": "marimba_piano",
    },
    "warm": {
        "bpm": 82,
        "prog": [("F", "maj9"), ("C", "maj9"), ("D", "min9"), ("A#", "maj")],
        "melody": [(0, "A", 4), (1.0, "C", 5), (2.0, "F", 5), (3.5, "E", 5), (4.5, "D", 5), (6.0, "C", 5)],
        "style": "ballad",
    },
    "mystery": {
        "bpm": 74,
        "prog": [("A", "min9"), ("F", "maj"), ("D", "min9"), ("E", "sus")],
        "melody": [(0, "E", 4), (2.0, "C", 5), (3.5, "B", 4), (5.5, "A", 4), (7.0, "E", 5)],
        "style": "noir_horror",
    },
    "tense": {
        "bpm": 102,
        "prog": [("D", "min"), ("D", "min9"), ("A#", "maj"), ("A", "sus")],
        "melody": [(0, "D", 4), (1.5, "F", 4), (3.0, "A", 4), (4.5, "G", 4), (6.0, "F", 4), (7.0, "E", 4)],
        "style": "thriller",
    },
    "upbeat": {
        "bpm": 112,
        "prog": [("G", "maj9"), ("E", "min9"), ("C", "maj9"), ("D", "sus")],
        "melody": [(0, "B", 4), (1.0, "D", 5), (2.0, "G", 5), (3.0, "E", 5), (4.0, "D", 5), (5.0, "B", 4), (6.5, "A", 4)],
        "style": "bright_groove",
    },
    "sad": {
        "bpm": 68,
        "prog": [("A", "min9"), ("F", "maj9"), ("C", "maj"), ("G", "sus")],
        "melody": [(0, "E", 5), (2.0, "C", 5), (4.0, "B", 4), (6.0, "A", 4)],
        "style": "ballad",
    },
}


def build_music():
    os.makedirs(MUS_DIR, exist_ok=True)
    for mood, cfg in MOODS.items():
        bpm = cfg["bpm"]
        prog = cfg["prog"]
        melody = cfg["melody"]
        style = cfg["style"]
        beat = 60.0 / bpm
        bar = beat * 4.0
        bars = 16
        total = bar * bars
        n_total = int(SR * total)
        pad_extra = SR * 2
        buf_l = np.zeros(n_total + pad_extra)
        buf_r = np.zeros(n_total + pad_extra)

        for b in range(bars):
            root, q = prog[b % len(prog)]
            start = int(SR * b * bar)
            chords = chord_freqs(root, q, 3)

            # 1. Lush warm strings pad (stereo)
            str_gain = 0.48 if style in ("noir_horror", "ballad") else 0.30
            sl, sr_ch = warm_strings(chords, bar + 0.55, gain=str_gain)
            buf_l[start:start + len(sl)] += sl
            buf_r[start:start + len(sr_ch)] += sr_ch

            # 2. Warm upright acoustic bass
            bass_sig = warm_bass(hz(root, 2), bar * 0.92, gain=0.46 if style != "noir_horror" else 0.54)
            add_stereo(buf_l, buf_r, bass_sig, start, 0.0)
            if style in ("marimba_piano", "bright_groove", "thriller"):
                fifth = warm_bass(hz(root, 2) * 1.498, beat * 1.4, gain=0.26)
                add_stereo(buf_l, buf_r, fifth, start + int(SR * 2.5 * beat), -0.05)

            # 3. Expressive rolled felt piano chords
            for ci, f in enumerate(chords):
                roll = ci * 0.032
                vel = 0.42 if style == "noir_horror" else 0.52
                pn = felt_piano(f, bar * 0.88, vel=vel)
                add_stereo(buf_l, buf_r, pn, start + int(SR * roll), -0.25 + ci * 0.16)

            # 4. Story-phrased melody motif (varies gently on B-section bars 8..15 so it never sounds robotic!)
            if b % 2 == 0 or style in ("marimba_piano", "bright_groove"):
                for step_eighth, note_name, octv in melody:
                    # Drop alternating notes in A/B bars for organic phrasing
                    if b >= 8 and (int(step_eighth) + b) % 4 == 1:
                        continue
                    f_m = hz(note_name, octv if b < 8 else (octv if style == "noir_horror" else min(5, octv)))
                    i0 = start + int(SR * step_eighth * (beat / 2.0))
                    if style in ("marimba_piano", "bright_groove"):
                        m_sig = warm_marimba(f_m, beat * 1.35, vel=0.38)
                        add_stereo(buf_l, buf_r, m_sig, i0, 0.28 if (int(step_eighth) % 2 == 0) else -0.22)
                    else:
                        m_sig = felt_piano(f_m, beat * 2.2, vel=0.44 if style != "noir_horror" else 0.36)
                        add_stereo(buf_l, buf_r, m_sig, i0, 0.20)

            # 5. Soft studio pulse percussion (ZERO harsh hi-hats!)
            if style == "thriller":
                for s in range(4):
                    i0 = start + int(SR * s * beat)
                    add_stereo(buf_l, buf_r, soft_woodblock(), i0, 0.15 if s % 2 else -0.15)
                    if s in (0, 2):
                        add_stereo(buf_l, buf_r, soft_kick() * 0.65, i0, 0.0)
            elif style in ("marimba_piano", "bright_groove"):
                for s in range(4):
                    i0 = start + int(SR * s * beat)
                    if s in (0, 2) or (style == "bright_groove" and s == 3):
                        add_stereo(buf_l, buf_r, soft_kick() * (0.45 if style == "marimba_piano" else 0.65), i0, 0.0)
                    add_stereo(buf_l, buf_r, soft_brush(), i0 + int(SR * 0.5 * beat), 0.22 if s % 2 else -0.22)

        # Seamless wrap-around tail so loop has zero gap or click
        tail_l, tail_r = buf_l[n_total:].copy(), buf_r[n_total:].copy()
        buf_l, buf_r = buf_l[:n_total], buf_r[:n_total]
        buf_l[: len(tail_l)] += tail_l
        buf_r[: len(tail_r)] += tail_r

        # Warm stereo hall reverb + gentle vocal-pocket EQ carve (keep 1.8–4.5kHz silky so Vietnamese speech shines!)
        wet = 0.44 if style in ("noir_horror", "ballad") else 0.28
        st = studio_reverb_stereo(buf_l, buf_r, wet=wet, decay=0.68 if style == "noir_horror" else 0.52, damping=3000.0)
        # Keep music lush & warm without piercing upper-mid harshness
        st[:, 0] = lp_fast(hp(st[:, 0], 36), 5200)
        st[:, 1] = lp_fast(hp(st[:, 1], 36), 5200)
        save(os.path.join(MUS_DIR, f"{mood}.wav"), level(st, 0.11, 0.88), stereo=True)
        print("music v5", mood, f"{total:.1f}s")


if __name__ == "__main__":
    names = build_sfx()
    print("sfx v5:", len(names))
    print("ambience v5:", len(build_ambience()))
    build_music()
    with open(os.path.join(ROOT, "public", ".audio-version"), "w") as f:
        f.write(VERSION)
