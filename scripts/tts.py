"""Narration via VieNeu-TTS v3 Turbo (48kHz native Vietnamese voices e.g. 'Ngọc Huyền', 'Thiện Minh', 'Quỳnh Anh')
with optional instant Ngọc Huyền 2.0 voice cloning (assets/voices/ngoc-huyen-2.0.wav or VIENEU_REF_AUDIO),
per-shot character voices, hushed whisper delivery, and dramatic pre-twist silence pauses.

usage: python3 scripts/tts.py <text_file> <out_mp3> <out_words_json> [voice] [rate] [pitch]
If <out_dir>/tts-meta.json exists beside <text_file>, reads per-shot directives:
  [{"voice": "Ngọc Huyền", "whisper": false, "prePauseSec": 0.62}, ...]
"""
import asyncio
import json
import os
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

# Canonical VieNeu-TTS preset aliases so legacy/brand voice IDs resolve to real 48kHz VieNeu voices.
VIENEU_ALIASES = {
    "ngọc huyền": "Ngọc Huyền",
    "ngọc huyền 2.0": "Ngọc Huyền",
    "ngoc huyen": "Ngọc Huyền",
    "ngoc huyen 2.0": "Ngọc Huyền",
    "ngoc-huyen": "Ngọc Huyền",
    "ngoc-huyen-2.0": "Ngọc Huyền",
    "ngoc-huyen-vieneu": "Ngọc Huyền",
    "ngoc-huyen-3.0-sieu-ngot": "Ngọc Huyền",
    "hải đăng": "Hải Đăng",
    "hai dang": "Hải Đăng",
    "hai-dang": "Hải Đăng",
    "hai-dang-vieneu": "Hải Đăng",
    "thiện minh": "Thiện Minh",
    "thien minh": "Thiện Minh",
    "trúc ly": "Trúc Ly",
    "truc ly": "Trúc Ly",
    "mai anh": "Mai Anh",
    "ngọc linh": "Ngọc Linh",
    "đoan trang": "Đoan Trang",
    "thùy dung": "Thùy Dung",
    "quang sơn": "Quang Sơn",
    "ngọc trân": "Ngọc Trân",
    "quỳnh anh": "Quỳnh Anh",
    "mỹ duyên": "Mỹ Duyên",
    "đức trí": "Đức Trí",
    "adam bựa": "Adam bựa",
}

EMOTION_TAG_RE = re.compile(r"\[(?:cười|thở dài|hắng giọng|chuckle|sigh|clear throat)\]|<\|emotion_\d+\|>", re.IGNORECASE)


def find_ffmpeg() -> str:
    env_bin = os.environ.get("BEAN_FFMPEG")
    if env_bin and os.path.exists(env_bin):
        return env_bin
    sys_bin = shutil.which("ffmpeg")
    if sys_bin:
        return sys_bin
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def resolve_vieneu_voice(voice: str):
    key = voice.strip().lower()
    if key in VIENEU_ALIASES:
        return VIENEU_ALIASES[key]
    if "vieneu" in key or "ngoc-huyen" in key or "ngoc huyen" in key or "ngọc huyền" in key:
        return "Ngọc Huyền"
    if not re.match(r"^[a-z]{2}-[A-Z]{2}-", voice.strip()):
        return voice.strip()
    return None


def find_ngoc_huyen_clone_ref() -> str | None:
    """Checks for an optional clean 5-8s Ngọc Huyền 2.0 voice-cloning reference WAV/MP3."""
    env_ref = os.environ.get("VIENEU_REF_AUDIO", "").strip()
    if env_ref and os.path.isfile(env_ref):
        return env_ref
    for rel in (
        "assets/voices/ngoc-huyen-2.0.wav",
        "assets/voices/ngoc-huyen-2.0.mp3",
        "assets/voices/ngoc-huyen-ref.wav",
    ):
        cand = REPO_ROOT / rel
        if cand.is_file() and cand.stat().st_size > 4096:
            return str(cand)
    return None


def parse_rate_factor(rate: str) -> float:
    m = re.match(r"^([+-]?\d+(?:\.\d+)?)%$", rate.strip())
    if not m:
        return 1.0
    pct = float(m.group(1))
    return max(0.75, min(1.40, 1.0 + pct / 100.0))


def _ensure_tokenizers_compat():
    """Verify HuggingFace `tokenizers` exposes Tokenizer.encode() required by VieNeu-TTS v3 Turbo ONNX."""
    import tokenizers

    if not hasattr(tokenizers.Tokenizer, "encode"):
        raise RuntimeError(
            "Incompatible `tokenizers` version detected (missing Tokenizer.encode — likely tokenizers>=1.0.0). "
            "Fix with: pip install 'tokenizers>=0.20,<1.0'"
        )


def _apply_whisper_intimacy(wav, sr: int):
    """Subtle hushed-suspense voice sculpting for late-night horror beats (warm, crystal clear, never muffled)."""
    import numpy as np
    from scipy.signal import butter, filtfilt

    if wav.size < 256:
        return wav
    nyq = 0.5 * sr
    b, a = butter(2, min(0.95, 9500.0 / nyq), btype="low")
    soft = filtfilt(b, a, wav).astype(np.float32)
    return (0.55 * soft + 0.45 * wav) * 0.88


def load_shot_meta(text_file: str, line_count: int):
    meta_path = Path(text_file).parent / "tts-meta.json"
    if not meta_path.is_file():
        return [{} for _ in range(line_count)]
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return [data[i] if i < len(data) and isinstance(data[i], dict) else {} for i in range(line_count)]
    except Exception as e:
        print(f"tts: ignoring invalid tts-meta.json ({e})", file=sys.stderr)
    return [{} for _ in range(line_count)]


def synthesize_vieneu(text: str, voice_name: str, rate: str, out_mp3: str, shot_meta: list[dict]):
    import numpy as np
    import soundfile as sf

    _ensure_tokenizers_compat()
    from vieneu import Vieneu

    tts = Vieneu()
    sr = int(getattr(tts, "sample_rate", 48000) or 48000)
    rate_factor = parse_rate_factor(rate)
    clone_ref = find_ngoc_huyen_clone_ref() if voice_name == "Ngọc Huyền" else None
    if clone_ref:
        print(f"tts: Ngọc Huyền 2.0 instant voice-cloning active from {clone_ref}")

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines:
        lines = [text.strip()]

    # Natural human storytelling breath between shots (0.28s lets viewers absorb every plot beat comfortably!)
    base_shot_gap_sec = 0.28
    raw_chunks = []
    shot_spans = []  # (clean_display_line, speech_start_sec, speech_end_sec)
    cursor_sec = 0.0

    # Smooth, expressive VieNeu-TTS v3 Turbo sampling + shot-level speech guard (auto-retries dropped/truncated shots!)
    retry_temps = (0.58, 0.45, 0.35, 0.25)

    for idx, line in enumerate(lines):
        meta = shot_meta[idx] if idx < len(shot_meta) else {}
        pre_pause = float(meta.get("prePauseSec", 0.0) or 0.0)
        if idx > 0:
            gap_sec = max(base_shot_gap_sec, pre_pause) if pre_pause > 0 else base_shot_gap_sec
            # Scale gap by rate_factor so after ffmpeg atempo it lands on the exact target pause duration!
            gap_samples = int(sr * gap_sec * rate_factor)
            raw_chunks.append(np.zeros(gap_samples, dtype=np.float32))
            cursor_sec += gap_samples / sr

        # Only switch narrator voice when explicitly marked pureDialogue (never jarring mid-narration voice flips!)
        shot_voice_raw = str(meta.get("voice") or "").strip() if meta.get("pureDialogue") else ""
        shot_voice = resolve_vieneu_voice(shot_voice_raw) if shot_voice_raw else voice_name
        shot_voice = shot_voice or voice_name
        is_whisper = bool(meta.get("whisper", False))

        display_line = EMOTION_TAG_RE.sub("", line).strip()
        n_words = max(1, len(display_line.split()))
        # Expected natural Vietnamese speech window (~0.23s/word): catches early-EOS dropped shots & hallucination loops
        min_expected = max(0.65, n_words * 0.135)
        max_expected = max(3.2, n_words * 0.48)
        target_dur = n_words * 0.23

        def _trim_shot(arr):
            if arr.size == 0:
                return arr, 0.0, 0.0
            abs_a = np.abs(arr)
            pk = float(np.max(abs_a))
            if pk <= 1e-4:
                return arr, 0.0, arr.size / sr
            thr = max(pk * 0.015, 0.0025)
            nz_a = np.where(abs_a > thr)[0]
            if nz_a.size == 0:
                return arr, 0.0, arr.size / sr
            pad_a = int(sr * 0.035)
            lo_a = max(0, int(nz_a[0]) - pad_a)
            hi_a = min(arr.size, int(nz_a[-1]) + pad_a)
            cut = arr[lo_a:hi_a]
            inz = np.where(np.abs(cut) > thr)[0]
            s0 = (int(inz[0]) / sr) if inz.size else 0.0
            s1 = (int(inz[-1]) / sr) if inz.size else (cut.size / sr)
            return cut, s0, s1

        best = None  # (penalty, wav, in_start, in_end, dur)
        for attempt, temp in enumerate(retry_temps):
            infer_kwargs = dict(temperature=temp, top_k=20, top_p=0.90, repetition_penalty=1.18)
            if clone_ref and shot_voice == "Ngọc Huyền":
                cand = np.asarray(tts.infer(line, ref_audio=clone_ref, denoise=True, **infer_kwargs), dtype=np.float32).reshape(-1)
            else:
                cand = np.asarray(tts.infer(line, voice=shot_voice, **infer_kwargs), dtype=np.float32).reshape(-1)
            if cand.size == 0:
                continue
            cut, s0, s1 = _trim_shot(cand)
            dur = max(0.0, s1 - s0)
            rms = float(np.sqrt(np.mean(cut ** 2))) if cut.size else 0.0
            # Verify speech is present across the full span (not 70% dead silence with a click at the end)
            active_ratio = float(np.mean(np.abs(cut) > max(float(np.max(np.abs(cut))) * 0.04, 0.004))) if cut.size else 0.0
            ok = (min_expected <= dur <= max_expected) and (rms >= 0.008) and (active_ratio >= 0.28)
            pen = abs(dur - target_dur) + (0.0 if ok else 50.0) + (0.0 if rms >= 0.008 else 25.0)
            if best is None or pen < best[0]:
                best = (pen, cut, s0, s1, dur)
            if ok:
                if attempt > 0:
                    print(f"tts: shot #{idx} healed on retry {attempt} (dur={dur:.2f}s for {n_words} words, rms={rms:.3f})")
                break
            print(f"tts: shot #{idx} retry {attempt + 1}/{len(retry_temps)} (dur={dur:.2f}s vs expected {min_expected:.2f}..{max_expected:.2f}s, rms={rms:.3f}, active={active_ratio:.2f})")

        if best is None:
            continue
        _, wav, in_start, in_end, _ = best

        if is_whisper:
            wav = _apply_whisper_intimacy(wav, sr)

        # Smooth 8ms fade in/out to prevent clicks at shot joins
        fade = min(int(sr * 0.008), wav.size // 4)
        if fade > 0:
            ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
            wav[:fade] *= ramp
            wav[-fade:] *= ramp[::-1]

        display_line = EMOTION_TAG_RE.sub("", line).strip()
        shot_spans.append((display_line, cursor_sec + in_start, cursor_sec + in_end))
        raw_chunks.append(wav)
        cursor_sec += wav.size / sr

    if not raw_chunks:
        raise RuntimeError("VieNeu-TTS returned empty audio")

    full_wav = np.concatenate(raw_chunks)
    if hasattr(tts, "close"):
        try:
            tts.close()
        except Exception:
            pass

    ffmpeg_bin = find_ffmpeg()
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        tmp_wav = tf.name
    try:
        sf.write(tmp_wav, full_wav, sr, subtype="PCM_16")
        cmd = [ffmpeg_bin, "-y", "-i", tmp_wav]
        if abs(rate_factor - 1.0) > 0.005:
            cmd += ["-af", f"atempo={rate_factor:.4f}"]
        cmd += ["-ar", "48000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", out_mp3]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        if os.path.exists(tmp_wav):
            os.unlink(tmp_wav)

    # Build monotonic per-word timestamps locked to each shot's exact spoken boundaries & punctuation pauses
    words = []
    for line, raw_start, raw_end in shot_spans:
        s0 = raw_start / rate_factor
        s1 = raw_end / rate_factor
        span = max(0.15, s1 - s0)
        tokens = line.split()
        if not tokens:
            continue
        weights = []
        for tok in tokens:
            letters = len(re.sub(r"[^0-9A-Za-zÀ-ỹ]", "", tok))
            w = max(1.0, 0.72 + letters * 0.33)
            if tok.endswith((".", "!", "?", "…")):
                w += 1.5
            elif tok.endswith((",", ";", ":", "—", "–")):
                w += 0.85
            weights.append(w)
        total_w = sum(weights) or 1.0
        pos = s0
        for tok, w in zip(tokens, weights):
            dur = span * (w / total_w)
            w_end = min(s1, pos + dur)
            words.append({"text": tok, "start": round(pos, 3), "end": round(max(pos + 0.04, w_end), 3)})
            pos = w_end

    mode_label = "Ngọc Huyền 2.0 Clone" if clone_ref else voice_name
    print(f"tts (VieNeu-TTS 48kHz '{mode_label}', rate={rate}): {len(words)} words, {words[-1]['end'] if words else 0:.2f}s")
    return words


def _proxy():
    return os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")


async def synthesize_edge(text, voice, rate, pitch, tries=4):
    import aiohttp
    import edge_tts
    import edge_tts.communicate as edge_comms

    edge_comms._SSL_CTX = ssl.create_default_context()
    for attempt in range(1, tries + 1):
        audio, words = bytearray(), []
        try:
            connector = aiohttp.TCPConnector(ssl=ssl.create_default_context())
            comm = edge_tts.Communicate(
                text, voice, rate=rate, pitch=pitch, boundary="WordBoundary",
                connector=connector, proxy=_proxy(),
                connect_timeout=30, receive_timeout=60,
            )
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    audio += chunk["data"]
                elif chunk["type"] == "WordBoundary":
                    start = chunk["offset"] / 1e7
                    words.append({"text": chunk["text"], "start": round(start, 3), "end": round(start + chunk["duration"] / 1e7, 3)})
            return bytes(audio), words
        except Exception as e:
            if attempt == tries:
                raise
            print(f"tts: attempt {attempt} failed ({type(e).__name__}), retrying")
            await asyncio.sleep(3 * attempt)


async def main():
    text_file, out_mp3, out_json = sys.argv[1:4]
    voice = sys.argv[4] if len(sys.argv) > 4 else "Ngọc Huyền"
    rate = sys.argv[5] if len(sys.argv) > 5 else "+0%"
    pitch = sys.argv[6] if len(sys.argv) > 6 else "+0Hz"
    text = open(text_file, encoding="utf8").read()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    shot_meta = load_shot_meta(text_file, len(lines))

    vieneu_voice = resolve_vieneu_voice(voice)
    if vieneu_voice:
        last_err = None
        for attempt in range(1, 3):
            try:
                words = synthesize_vieneu(text, vieneu_voice, rate, out_mp3, shot_meta)
                json.dump(words, open(out_json, "w", encoding="utf8"), indent=0, ensure_ascii=False)
                return
            except Exception as e:
                last_err = e
                print(f"tts: VieNeu-TTS attempt {attempt}/2 failed ({e})", file=sys.stderr)
        # FAIL CLOSED by default so CI NEVER silently publishes robotic edge-tts when Ngọc Huyền is requested!
        if os.environ.get("BEAN_ALLOW_EDGE_FALLBACK", "0") != "1":
            raise RuntimeError(
                f"VieNeu-TTS 48kHz '{vieneu_voice}' failed after 2 attempts ({last_err}). "
                "Refusing silent downgrade to robotic Edge-TTS! Fix tokenizers<1.0 / HF cache, "
                "or set BEAN_ALLOW_EDGE_FALLBACK=1 only for offline emergency debugging."
            )
        print(f"tts: BEAN_ALLOW_EDGE_FALLBACK=1 set, falling back to edge-tts vi-VN-HoaiMyNeural", file=sys.stderr)
        voice = "vi-VN-HoaiMyNeural"

    flat_text = " ".join(EMOTION_TAG_RE.sub("", ln.strip()) for ln in text.splitlines() if ln.strip())
    audio, words = await synthesize_edge(flat_text, voice, rate, pitch)
    with open(out_mp3, "wb") as f:
        f.write(audio)
    tokens = flat_text.split()
    ti = 0
    norm = lambda s: "".join(c for c in s.lower() if c.isalnum())
    for w in words:
        for k in range(ti, min(ti + 4, len(tokens))):
            if norm(tokens[k]) == norm(w["text"]):
                w["text"] = tokens[k]
                ti = k + 1
                break
    json.dump(words, open(out_json, "w", encoding="utf8"), indent=0, ensure_ascii=False)
    print(f"tts (edge-tts '{voice}'): {len(words)} words, {words[-1]['end'] if words else 0:.2f}s")


asyncio.run(main())
